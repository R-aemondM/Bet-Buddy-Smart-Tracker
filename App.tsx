
import React, { useState, useEffect } from 'react';
import { LayoutDashboard, PlusCircle, History, Wallet, TrendingUp, Trophy, Settings as SettingsIcon, Sun, Moon, Trash2, X, BarChart3, FolderOpen, Edit2, Check, Plus, Coins, ArrowUpCircle, Save, AlertTriangle, Swords, User, LogIn, LogOut, ClipboardCheck, CheckCircle2, CloudDownload } from 'lucide-react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { useFirebaseAuth } from './components/FirebaseProvider';
import { OnlineRoomBar } from './components/OnlineRoomBar';
import { AdminScoreModal } from './components/AdminScoreModal';
import {
  MatchResult,
  applyMatchResultsToSlips,
  applyMatchResultsToVersusBets,
} from './services/matchGrader';
import {
  computeScoreFetchRanges,
  fetchOfficialScoresFromApi,
  markAutoScoreCheckDone,
  matchApiResultsToFixtures,
  shouldRunAutoScoreCheck,
} from './services/scoresApiService';
import {
  RoomLink,
  VersusRoomMeta,
  createVersusRoom,
  deleteMatchResult,
  deleteOnlineVersusBet,
  deleteSoloSlipFromCloud,
  fetchPublishedMatchResults,
  fetchUserProfile,
  fetchUserRoomLinks,
  joinVersusRoomByCode,
  publishMatchResult,
  saveOnlineVersusBet,
  saveSoloSlipToCloud,
  saveUserProfile,
  subscribePublishedMatchResults,
  updateRoomMemberInCloud,
} from './services/cloudSyncService';
import { Slip, SlipStatus, Stats, Currency, CURRENCY_SYMBOLS, Leg, LegStatus, VersusPlayer, VersusBet, VersusBetStatus, calculateVersusStatus, calculateVersusPlayerBalance, getPlayerNetForBet } from './types';
import { StatsCard } from './components/StatsCard';
import { SlipList, cleanNotes } from './components/SlipList';
import { NewSlipForm } from './components/NewSlipForm';
import { StatisticsPanel } from './components/StatisticsPanel';
import { NewVersusBetForm } from './components/NewVersusBetForm';
import { VersusBetList } from './components/VersusBetList';
import { VersusDashboard } from './components/VersusDashboard';
import { VersusStatsPanel } from './components/VersusStatsPanel';

const DEFAULT_LEAGUES = [
  'EPL', 'La Liga', 'Bundesliga', 'Serie A', 'Ligue 1', 
  'UCL', 'UEL', 'MLS', 'Eredivisie', 'Championship'
];

const STARTING_BALANCE = 1000;

const DEFAULT_VERSUS_PLAYERS: VersusPlayer[] = [
  { id: 'p1', name: 'Player 1', startingBalance: STARTING_BALANCE, color: '#dc2626' },
  { id: 'p2', name: 'Player 2', startingBalance: STARTING_BALANCE, color: '#f97316' },
];

const VERSUS_COLORS = ['#dc2626', '#f97316', '#10b981', '#ec4899', '#8b5cf6'];

const App: React.FC = () => {
  const { user, authReady, isAdmin, authError, signInWithGoogle, signOutUser, clearAuthError } = useFirebaseAuth();

  const [appMode, setAppMode] = useState<'solo' | 'versus'>(() => {
    return (localStorage.getItem('smartbet_app_mode') as 'solo' | 'versus') || 'solo';
  });
  const [activeTab, setActiveTab] = useState<'dashboard' | 'active' | 'settled' | 'create' | 'stats'>('dashboard');
  
  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
    confirmText?: string;
    cancelText?: string;
    isDanger?: boolean;
  } | null>(null);

  const triggerConfirm = (
    title: string,
    message: string,
    onConfirm: () => void,
    options?: { confirmText?: string; cancelText?: string; isDanger?: boolean }
  ) => {
    setConfirmDialog({
      isOpen: true,
      title,
      message,
      onConfirm: () => {
        onConfirm();
        setConfirmDialog(null);
      },
      confirmText: options?.confirmText || 'Confirm',
      cancelText: options?.cancelText || 'Cancel',
      isDanger: options?.isDanger !== false,
    });
  };

  const [slips, setSlips] = useState<Slip[]>(() => {
    const saved = localStorage.getItem('smartbet_slips');
    return saved ? JSON.parse(saved) : [];
  });
  
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    return (localStorage.getItem('smartbet_theme') as 'light' | 'dark') || 'dark';
  });

  const [currency, setCurrency] = useState<Currency>(() => {
    return (localStorage.getItem('smartbet_currency') as Currency) || 'ZAR';
  });

  const [startingBalance, setStartingBalance] = useState<number>(() => {
    const savedStarting = localStorage.getItem('smartbet_starting_balance');
    if (savedStarting !== null) return parseFloat(savedStarting);

    // Migration fallback
    const savedBankroll = localStorage.getItem('smartbet_bankroll');
    if (savedBankroll !== null) {
      const slipsSaved = localStorage.getItem('smartbet_slips');
      const parsedSlips: Slip[] = slipsSaved ? JSON.parse(slipsSaved) : [];
      const wonReturns = parsedSlips
        .filter(s => s.status === SlipStatus.WON)
        .reduce((acc, s) => acc + s.potentialReturn, 0);
      const activeAndSettledStaked = parsedSlips
        .filter(s => s.status !== SlipStatus.VOID)
        .reduce((acc, s) => acc + s.stake, 0);
      
      const val = parseFloat(savedBankroll) - wonReturns + activeAndSettledStaked;
      localStorage.setItem('smartbet_starting_balance', val.toString());
      return val;
    }
    return STARTING_BALANCE;
  });

  const [customLeagues, setCustomLeagues] = useState<string[]>(() => {
    const saved = localStorage.getItem('smartbet_custom_leagues');
    return saved ? JSON.parse(saved) : DEFAULT_LEAGUES;
  });

  const [selectedFolder, setSelectedFolder] = useState<string>('All');
  const [showSettings, setShowSettings] = useState(false);
  const [editingSlip, setEditingSlip] = useState<Slip | null>(null);
  const [newLeagueInput, setNewLeagueInput] = useState('');
  const [isEditingBalance, setIsEditingBalance] = useState(false);

  // ==========================================
  // Versus Mode State (Completely Separate)
  // ==========================================
  const [versusPlayers, setVersusPlayers] = useState<VersusPlayer[]>(() => {
    const saved = localStorage.getItem('smartbet_versus_players');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length >= 2) {
          return parsed.map((p: any) => {
            if (p?.id === 'p1' && p?.name === 'You') return { ...p, name: 'Player 1' };
            if (p?.id === 'p2' && p?.name === 'Friend') return { ...p, name: 'Player 2' };
            return p;
          });
        }
      } catch {}
    }
    return DEFAULT_VERSUS_PLAYERS;
  });

  const [versusBets, setVersusBets] = useState<VersusBet[]>(() => {
    const saved = localStorage.getItem('smartbet_versus_bets');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {}
    }
    return [];
  });

  const [editingVersusBet, setEditingVersusBet] = useState<VersusBet | null>(null);
  const [newVersusPlayerInput, setNewVersusPlayerInput] = useState('');

  // ==========================================
  // Cloud Sync, Online Versus Rooms & Admin Score Entry
  // ==========================================
  const [cloudProfileLoaded, setCloudProfileLoaded] = useState(false);
  const [roomLinks, setRoomLinks] = useState<RoomLink[]>([]);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(() => {
    return localStorage.getItem('smartbet_active_room_id') || null;
  });
  const [onlineMembers, setOnlineMembers] = useState<VersusPlayer[]>([]);
  const [onlineBets, setOnlineBets] = useState<VersusBet[]>([]);
  const [matchResults, setMatchResults] = useState<MatchResult[]>([]);
  const [showAdminScores, setShowAdminScores] = useState(false);
  const [isSyncingResults, setIsSyncingResults] = useState(false);
  const [syncToast, setSyncToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setSyncToast(msg);
    setTimeout(() => setSyncToast(prev => (prev === msg ? null : prev)), 4500);
  };

  const activeRoom: VersusRoomMeta | null = React.useMemo(() => {
    if (!user || !activeRoomId) return null;
    const found = roomLinks.find(r => r.roomId === activeRoomId);
    if (!found) return null;
    return {
      id: found.roomId,
      code: found.roomId,
      name: found.roomName,
      ownerId: found.ownerId,
      startingBalance: STARTING_BALANCE,
    };
  }, [user, activeRoomId, roomLinks]);

  const effectiveVersusPlayers = activeRoom ? onlineMembers : versusPlayers;
  const effectiveVersusBets = activeRoom ? onlineBets : versusBets;

  useEffect(() => {
    if (activeRoomId) {
      localStorage.setItem('smartbet_active_room_id', activeRoomId);
    } else {
      localStorage.removeItem('smartbet_active_room_id');
    }
  }, [activeRoomId]);

  useEffect(() => {
    localStorage.setItem('smartbet_app_mode', appMode);
  }, [appMode]);

  useEffect(() => {
    localStorage.setItem('smartbet_versus_players', JSON.stringify(versusPlayers));
  }, [versusPlayers]);

  useEffect(() => {
    localStorage.setItem('smartbet_versus_bets', JSON.stringify(versusBets));
  }, [versusBets]);

  // Load private profile, room links, and published official match results on sign-in
  useEffect(() => {
    if (!authReady || !user) {
      setCloudProfileLoaded(false);
      setRoomLinks([]);
      setOnlineMembers([]);
      setOnlineBets([]);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const [profile, links, results] = await Promise.all([
          fetchUserProfile(user.uid),
          fetchUserRoomLinks(user.uid),
          fetchPublishedMatchResults(),
        ]);
        if (cancelled) return;

        if (profile) {
          setStartingBalance(profile.startingBalance);
          setCurrency(profile.currency);
          if (profile.customLeagues.length > 0) setCustomLeagues(profile.customLeagues);
          if (profile.activeRoomId && links.some(l => l.roomId === profile.activeRoomId)) {
            setActiveRoomId(profile.activeRoomId);
          }
        } else {
          await saveUserProfile({
            uid: user.uid,
            displayName: user.displayName || 'Player',
            startingBalance,
            currency,
            customLeagues,
          });
        }

        setRoomLinks(links);
        setMatchResults(results);
        if (activeRoomId && !links.some(l => l.roomId === activeRoomId)) {
          setActiveRoomId(links[0]?.roomId || null);
        }
        setCloudProfileLoaded(true);
      } catch (err) {
        console.error('Failed to hydrate cloud profile:', err);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, user?.uid]);

  // Live sync for user's private Solo Slips
  useEffect(() => {
    if (!authReady || !user) return;
    const path = `users/${user.uid}/slips`;
    const q = query(
      collection(db, 'users', user.uid, 'slips'),
      where('ownerId', '==', user.uid),
      limit(100)
    );
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const cloudSlips: Slip[] = snapshot.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: String(d.id || docSnap.id),
            createdAt: Number(d.createdAtMs || Date.now()),
            legs: Array.isArray(d.legs) ? d.legs : [],
            stake: Number(d.stake || 0),
            odds: Number(d.odds || 1),
            potentialReturn: Number(d.potentialReturn || 0),
            status: (d.status as SlipStatus) || SlipStatus.PENDING,
            folder: typeof d.folder === 'string' ? d.folder : undefined,
            groundingUrls: Array.isArray(d.groundingUrls) ? d.groundingUrls : undefined,
          };
        });
        cloudSlips.sort((a, b) => b.createdAt - a.createdAt);
        // Only overwrite local slips once cloud has data or user explicitly saves
        if (cloudSlips.length > 0 || snapshot.metadata.fromCache === false) {
          if (cloudSlips.length > 0) {
            setSlips(cloudSlips);
          }
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
    return unsubscribe;
  }, [authReady, user?.uid]);

  // Live sync for published Official Match Results (so confirmed bookings, cards, and scores reach all devices immediately)
  useEffect(() => {
    if (!authReady || !user) return;
    return subscribePublishedMatchResults(
      (results) => {
        setMatchResults(results);
      },
      (error) => {
        console.warn('Could not subscribe to matchResults:', error);
        showToast('Live result updates paused — check your connection or sign in again.');
      }
    );
  }, [authReady, user?.uid]);

  // Live sync for active Online Versus Room (members + duels)
  useEffect(() => {
    if (!authReady || !user || !activeRoomId) {
      setOnlineMembers([]);
      setOnlineBets([]);
      return;
    }

    const membersPath = `rooms/${activeRoomId}/members`;
    const betsPath = `rooms/${activeRoomId}/bets`;

    const unsubMembers = onSnapshot(
      query(collection(db, 'rooms', activeRoomId, 'members'), limit(50)),
      (snapshot) => {
        const members: VersusPlayer[] = snapshot.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: String(d.uid || docSnap.id),
            name: String(d.displayName || 'Player'),
            startingBalance: Number(d.startingBalance ?? STARTING_BALANCE),
            color: String(d.color || '#dc2626'),
          };
        });
        setOnlineMembers(members);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, membersPath);
      }
    );

    const unsubBets = onSnapshot(
      query(collection(db, 'rooms', activeRoomId, 'bets'), limit(100)),
      (snapshot) => {
        const bets: VersusBet[] = snapshot.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: String(d.id || docSnap.id),
            createdAt: Number(d.createdAtMs || Date.now()),
            fixtureId: typeof d.fixtureId === 'string' ? d.fixtureId : undefined,
            matchName: String(d.matchName || ''),
            league: typeof d.league === 'string' ? d.league : undefined,
            date: String(d.date || ''),
            sideA: d.sideA,
            sideB: d.sideB,
            status: (d.status as VersusBetStatus) || VersusBetStatus.PENDING,
            settledAt: typeof d.settledAtMs === 'number' ? d.settledAtMs : undefined,
            groundingUrls: Array.isArray(d.groundingUrls) ? d.groundingUrls : undefined,
          };
        });
        bets.sort((a, b) => b.createdAt - a.createdAt);
        setOnlineBets(bets);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, betsPath);
      }
    );

    return () => {
      unsubMembers();
      unsubBets();
    };
  }, [authReady, user?.uid, activeRoomId]);

  // Persist profile preference changes back to cloud (debounced)
  useEffect(() => {
    if (!authReady || !user || !cloudProfileLoaded) return;
    const timer = setTimeout(() => {
      saveUserProfile({
        uid: user.uid,
        displayName: user.displayName || 'Player',
        startingBalance,
        currency,
        customLeagues,
        activeRoomId: activeRoomId || undefined,
      }).catch(() => {});
    }, 1200);
    return () => clearTimeout(timer);
  }, [authReady, user?.uid, cloudProfileLoaded, startingBalance, currency, customLeagues, activeRoomId]);



  const wonReturns = React.useMemo(() => {
    return slips
      .filter(s => s.status === SlipStatus.WON)
      .reduce((acc, s) => acc + s.potentialReturn, 0);
  }, [slips]);

  const activeAndSettledStaked = React.useMemo(() => {
    return slips
      .filter(s => s.status !== SlipStatus.VOID)
      .reduce((acc, s) => acc + s.stake, 0);
  }, [slips]);

  const bankroll = React.useMemo(() => {
    return startingBalance + wonReturns - activeAndSettledStaked;
  }, [startingBalance, wonReturns, activeAndSettledStaked]);

  const [balanceInput, setBalanceInput] = useState(bankroll.toString());

  const [stats, setStats] = useState<Stats>({
    totalSlips: 0, wins: 0, losses: 0, winRate: 0,
    totalStaked: 0, totalReturned: 0, profit: 0, roi: 0
  });

  const uniqueFolders = React.useMemo(() => {
    const folders = new Set<string>();
    slips.forEach(s => { if (s.folder) folders.add(s.folder); });
    return Array.from(folders).sort();
  }, [slips]);

  useEffect(() => { localStorage.setItem('smartbet_slips', JSON.stringify(slips)); }, [slips]);
  
  useEffect(() => {
    localStorage.setItem('smartbet_starting_balance', startingBalance.toString());
  }, [startingBalance]);

  useEffect(() => {
    localStorage.setItem('smartbet_bankroll', bankroll.toString());
    if (!isEditingBalance) setBalanceInput(bankroll.toString());
  }, [bankroll, isEditingBalance]);

  useEffect(() => {
    localStorage.setItem('smartbet_theme', theme);
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => { localStorage.setItem('smartbet_currency', currency); }, [currency]);
  useEffect(() => { localStorage.setItem('smartbet_custom_leagues', JSON.stringify(customLeagues)); }, [customLeagues]);

  useEffect(() => {
    const settledSlips = slips.filter(s => s.status === SlipStatus.WON || s.status === SlipStatus.LOST || s.status === SlipStatus.VOID);
    const totalSlips = settledSlips.filter(s => s.status !== SlipStatus.VOID).length;
    const wins = settledSlips.filter(s => s.status === SlipStatus.WON).length;
    const losses = settledSlips.filter(s => s.status === SlipStatus.LOST).length;
    const winRate = totalSlips > 0 ? (wins / totalSlips) * 100 : 0;
    
    const totalStaked = slips.reduce((acc, s) => acc + s.stake, 0);
    const totalReturned = settledSlips.filter(s => s.status === SlipStatus.WON).reduce((acc, s) => acc + s.potentialReturn, 0);
    const voidReturned = settledSlips.filter(s => s.status === SlipStatus.VOID).reduce((acc, s) => acc + s.stake, 0);
    
    const settledStaked = settledSlips.reduce((acc, s) => acc + s.stake, 0);
    const profit = (totalReturned + voidReturned) - settledStaked;
    const roi = (settledStaked - voidReturned) > 0 ? (profit / (settledStaked - voidReturned)) * 100 : 0;

    setStats({ totalSlips, wins, losses, winRate, totalStaked, totalReturned, profit, roi });
  }, [slips]);



  const handleSaveSlip = (savedSlip: Slip) => {
    const existing = slips.find(s => s.id === savedSlip.id);
    if (existing) {
      setSlips(slips.map(s => s.id === savedSlip.id ? savedSlip : s));
    } else {
      setSlips([savedSlip, ...slips]);
    }
    if (user) {
      saveSoloSlipToCloud(user.uid, savedSlip, Boolean(existing)).catch((err: any) => {
        showToast(err?.message || 'Saved locally, but could not sync slip to cloud.');
      });
    }
    setEditingSlip(null);
    if (savedSlip.status === SlipStatus.PENDING) {
      setActiveTab('active');
    } else {
      setActiveTab('settled');
    }
  };

  const handleUpdateSlip = (updatedSlip: Slip) => {
    setSlips(slips.map(s => s.id === updatedSlip.id ? updatedSlip : s));
    if (user) {
      saveSoloSlipToCloud(user.uid, updatedSlip, true).catch((err: any) => {
        showToast(err?.message || 'Updated locally, but could not sync slip to cloud.');
      });
    }
  };

  const handleDeleteSlip = (slipId: string) => {
    const slipToDelete = slips.find(s => s.id === slipId);
    if (!slipToDelete) return;

    triggerConfirm(
      "Delete Bet Slip?",
      "Are you sure you want to delete this bet slip? This action cannot be undone.",
      () => {
        if (slipToDelete.status !== SlipStatus.PENDING) {
          // If the slip is complete (WON, LOST, or VOID), we adjust startingBalance
          // so that the current bankroll value remains unchanged after deletion.
          const oldBankroll = bankroll;
          const updatedSlips = slips.filter(s => s.id !== slipId);
          
          const newWonReturns = updatedSlips
            .filter(s => s.status === SlipStatus.WON)
            .reduce((acc, s) => acc + s.potentialReturn, 0);
            
          const newActiveAndSettledStaked = updatedSlips
            .filter(s => s.status !== SlipStatus.VOID)
            .reduce((acc, s) => acc + s.stake, 0);
            
          const newStartingBalance = oldBankroll - newWonReturns + newActiveAndSettledStaked;
          
          setStartingBalance(newStartingBalance);
          setSlips(updatedSlips);
        } else {
          // If it is pending, we just delete it (refunding the stake naturally)
          setSlips(slips.filter(s => s.id !== slipId));
        }
        if (user) {
          deleteSoloSlipFromCloud(user.uid, slipId).catch(() => {});
        }
      },
      { confirmText: "Delete", isDanger: true }
    );
  };
  
  const handleEditSlip = (slip: Slip) => {
    if (slip.status !== SlipStatus.PENDING) {
      showToast("This slip is confirmed and locked. It cannot be edited.");
      return;
    }
    setEditingSlip(slip);
    setActiveTab('create');
  };

  const handleResetStats = () => {
    triggerConfirm(
      "Reset All Data?",
      "Are you sure you want to reset all data? This will permanently wipe all your bet slips, statistics, customized leagues, and restore the default virtual balance.",
      () => {
        setSlips([]);
        setStartingBalance(STARTING_BALANCE);
        setCustomLeagues(DEFAULT_LEAGUES);
        setSelectedFolder('All');
        setEditingSlip(null);
        setIsEditingBalance(false);
        setBalanceInput(STARTING_BALANCE.toString());
        
        localStorage.setItem('smartbet_slips', JSON.stringify([]));
        localStorage.setItem('smartbet_starting_balance', STARTING_BALANCE.toString());
        localStorage.setItem('smartbet_bankroll', STARTING_BALANCE.toString());
        localStorage.setItem('smartbet_custom_leagues', JSON.stringify(DEFAULT_LEAGUES));
        
        setShowSettings(false);
      },
      { confirmText: "Reset Everything", isDanger: true }
    );
  };

  const handleSetBalance = () => {
    const val = parseFloat(balanceInput);
    if (!isNaN(val)) {
      const newStarting = val - wonReturns + activeAndSettledStaked;
      setStartingBalance(newStarting);
      setIsEditingBalance(false);
    }
  };

  const handleAddLeague = () => {
    const trimmed = newLeagueInput.trim();
    if (trimmed && !customLeagues.includes(trimmed)) {
      setCustomLeagues([...customLeagues, trimmed]);
      setNewLeagueInput('');
    }
  };

  const handleRemoveLeague = (league: string) => setCustomLeagues(customLeagues.filter(l => l !== league));

  const handleRenameFolder = (oldName: string, newName: string) => {
    const trimmed = newName.trim();
    if (!trimmed || trimmed === oldName) return;
    const applyRename = () => {
      const updated = slips.map(s => s.folder === oldName ? { ...s, folder: trimmed } : s);
      setSlips(updated);
      if (user) {
        updated.filter(s => s.folder === trimmed).forEach(s => {
          if (slips.some(orig => orig.id === s.id && orig.folder === oldName)) {
            saveSoloSlipToCloud(user.uid, s, true).catch(() => {});
          }
        });
      }
      if (selectedFolder === oldName) setSelectedFolder(trimmed);
    };
    if (uniqueFolders.includes(trimmed)) {
      triggerConfirm(
        "Merge Folders?",
        `A folder named "${trimmed}" already exists. Do you want to merge all bets from "${oldName}" into "${trimmed}"?`,
        applyRename,
        { confirmText: "Merge", isDanger: false }
      );
    } else {
      applyRename();
    }
  };

  const handleDeleteFolder = (folderName: string) => {
    triggerConfirm(
      "Ungroup Folder Bets?",
      `Are you sure you want to ungroup all bets in "${folderName}"? The bets themselves will not be deleted.`,
      () => {
        const affectedIds = new Set(slips.filter(s => s.folder === folderName).map(s => s.id));
        const updated = slips.map(s => s.folder === folderName ? { ...s, folder: undefined } : s);
        setSlips(updated);
        if (user) {
          updated.filter(s => affectedIds.has(s.id)).forEach(s => {
            saveSoloSlipToCloud(user.uid, s, true).catch(() => {});
          });
        }
        if (selectedFolder === folderName) setSelectedFolder('All');
      },
      { confirmText: "Ungroup", isDanger: true }
    );
  };

  // ==========================================
  // Versus Mode Handlers (Cloud-aware)
  // ==========================================
  const handleSaveVersusBet = async (savedBet: VersusBet) => {
    if (activeRoom && user) {
      const exists = onlineBets.some(b => b.id === savedBet.id);
      try {
        await saveOnlineVersusBet(activeRoom.id, user.uid, savedBet, exists);
      } catch (err: any) {
        showToast(err?.message || 'Could not save duel to room.');
        return;
      }
    } else {
      const exists = versusBets.some(b => b.id === savedBet.id);
      if (exists) {
        setVersusBets(prev => prev.map(b => (b.id === savedBet.id ? savedBet : b)));
      } else {
        setVersusBets(prev => [savedBet, ...prev]);
      }
    }
    setEditingVersusBet(null);
    setActiveTab(savedBet.status === VersusBetStatus.PENDING ? 'active' : 'settled');
  };

  const handleSaveMultipleVersusBets = async (savedBets: VersusBet[]) => {
    if (savedBets.length === 0) return;
    if (activeRoom && user) {
      const results = await Promise.allSettled(
        savedBets.map(bet => saveOnlineVersusBet(activeRoom.id, user.uid, bet, false))
      );
      const failed = results.filter(r => r.status === 'rejected').length;
      const succeeded = savedBets.length - failed;
      if (failed > 0) {
        showToast(`Saved ${succeeded} of ${savedBets.length} duels (${failed} failed). Check room permissions and try again.`);
      } else {
        showToast(`Locked in ${succeeded} duel${succeeded === 1 ? '' : 's'} in ${activeRoom.name}!`);
      }
    } else {
      setVersusBets(prev => [...savedBets, ...prev]);
      showToast(`Locked in ${savedBets.length} duel${savedBets.length === 1 ? '' : 's'}!`);
    }
    setEditingVersusBet(null);
    setActiveTab('active');
  };

  const handleUpdateVersusBet = (updatedBet: VersusBet) => {
    if (activeRoom && user) {
      saveOnlineVersusBet(activeRoom.id, user.uid, updatedBet, true).catch((err: any) => {
        showToast(err?.message || 'Could not update duel in room.');
      });
    } else {
      setVersusBets(prev => prev.map(b => (b.id === updatedBet.id ? updatedBet : b)));
    }
  };

  const handleEditVersusBet = (bet: VersusBet) => {
    if (bet.status !== VersusBetStatus.PENDING) return;
    setEditingVersusBet(bet);
    setActiveTab('create');
  };

  const handleDeleteVersusBet = (betId: string) => {
    const list = activeRoom ? onlineBets : versusBets;
    const betToDelete = list.find(b => b.id === betId);
    if (!betToDelete) return;

    triggerConfirm(
      'Delete Versus Duel?',
      betToDelete.status === VersusBetStatus.PENDING
        ? 'Are you sure you want to cancel and delete this pending duel? Both players will have their bet portions refunded.'
        : 'Are you sure you want to delete this settled duel record? Current player balances will be preserved.',
      () => {
        if (activeRoom && user) {
          if (betToDelete.status !== VersusBetStatus.PENDING && (activeRoom.ownerId === user.uid || isAdmin)) {
            onlineMembers.forEach(player => {
              const net = getPlayerNetForBet(betToDelete, player.id);
              if (net !== 0) {
                updateRoomMemberInCloud(
                  activeRoom.id,
                  { ...player, startingBalance: player.startingBalance + net },
                  true
                ).catch(() => {});
              }
            });
          }
          deleteOnlineVersusBet(activeRoom.id, betId).catch(() => {});
          return;
        }

        if (betToDelete.status !== VersusBetStatus.PENDING) {
          setVersusPlayers(prevPlayers =>
            prevPlayers.map(player => {
              const net = getPlayerNetForBet(betToDelete, player.id);
              if (net === 0) return player;
              return { ...player, startingBalance: player.startingBalance + net };
            })
          );
        }
        setVersusBets(prev => prev.filter(b => b.id !== betId));
      },
      { confirmText: 'Delete', isDanger: true }
    );
  };

  const handleAddVersusPlayer = (name: string): VersusPlayer | null => {
    if (activeRoom) {
      showToast('In an Online Room, share your room code so friends can join with Google Sign-In.');
      return effectiveVersusPlayers[0] || null;
    }
    const created: VersusPlayer = {
      id: 'p_' + Date.now().toString(36) + Math.random().toString(36).substring(2, 6),
      name: name.trim(),
      startingBalance: STARTING_BALANCE,
      color: VERSUS_COLORS[versusPlayers.length % VERSUS_COLORS.length],
    };
    setVersusPlayers(prev => [...prev, created]);
    return created;
  };

  const handleRenameVersusPlayer = (playerId: string, name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    if (activeRoom && user) {
      const target = onlineMembers.find(p => p.id === playerId);
      if (!target) return;
      const canEditBal = isAdmin || activeRoom.ownerId === user.uid;
      if (playerId !== user.uid && !canEditBal) return;
      updateRoomMemberInCloud(activeRoom.id, { ...target, name: trimmed }, canEditBal).catch(() => {});
      return;
    }
    setVersusPlayers(prev => prev.map(p => (p.id === playerId ? { ...p, name: trimmed } : p)));
  };

  const handleSetVersusPlayerBalance = (playerId: string, newBalance: number) => {
    if (isNaN(newBalance)) return;
    if (activeRoom && user) {
      const canEditBal = isAdmin || activeRoom.ownerId === user.uid;
      if (!canEditBal) {
        showToast('Only the room owner or admin can adjust online player balances.');
        return;
      }
      const target = onlineMembers.find(p => p.id === playerId);
      if (!target) return;
      const { pendingStaked, netProfit } = calculateVersusPlayerBalance(target, onlineBets);
      const newStarting = newBalance - netProfit + pendingStaked;
      updateRoomMemberInCloud(activeRoom.id, { ...target, startingBalance: newStarting }, true).catch(() => {});
      return;
    }
    setVersusPlayers(prev =>
      prev.map(player => {
        if (player.id !== playerId) return player;
        const { pendingStaked, netProfit } = calculateVersusPlayerBalance(player, versusBets);
        const newStarting = newBalance - netProfit + pendingStaked;
        return { ...player, startingBalance: newStarting };
      })
    );
  };

  const handleCreateRoom = async (roomName: string, roomStartingBalance: number) => {
    if (!user) return;
    const meta = await createVersusRoom({
      ownerUid: user.uid,
      ownerDisplayName: user.displayName || 'Player',
      roomName,
      startingBalance: roomStartingBalance,
    });
    setRoomLinks(prev => [...prev.filter(r => r.roomId !== meta.id), { roomId: meta.id, roomName: meta.name, ownerId: meta.ownerId }]);
    setActiveRoomId(meta.id);
    showToast(`Room "${meta.name}" created! Share code ${meta.code} with friends.`);
  };

  const handleJoinRoom = async (roomCode: string) => {
    if (!user) return;
    const meta = await joinVersusRoomByCode({
      uid: user.uid,
      displayName: user.displayName || 'Player',
      roomCode,
    });
    setRoomLinks(prev => [...prev.filter(r => r.roomId !== meta.id), { roomId: meta.id, roomName: meta.name, ownerId: meta.ownerId }]);
    setActiveRoomId(meta.id);
    showToast(`Joined online room "${meta.name}" (${meta.code})!`);
  };

  // Deterministic Zero-AI Score Sync using published Admin Match Results
  const applyResultsList = async (resultsList: MatchResult[]) => {
    const failedWrites: string[] = [];

    const soloRes = applyMatchResultsToSlips(slips, resultsList);
    if (soloRes.changedIds.length > 0) {
      setSlips(soloRes.updatedSlips);
      if (user) {
        for (const id of soloRes.changedIds) {
          const updated = soloRes.updatedSlips.find(s => s.id === id);
          if (!updated) continue;
          try {
            await saveSoloSlipToCloud(user.uid, updated, true);
          } catch (err: any) {
            console.error('Failed to persist graded solo slip:', id, err);
            failedWrites.push(`solo slip ${id.slice(0, 6)}`);
          }
        }
      }
    }

    const vRes = applyMatchResultsToVersusBets(effectiveVersusBets, resultsList);
    if (vRes.changedIds.length > 0) {
      if (activeRoom && user) {
        for (const id of vRes.changedIds) {
          const updated = vRes.updatedBets.find(b => b.id === id);
          if (!updated) continue;
          try {
            await saveOnlineVersusBet(activeRoom.id, user.uid, updated, true);
          } catch (err: any) {
            console.error('Failed to persist graded versus bet:', id, err);
            failedWrites.push(`versus duel ${updated.matchName}`);
          }
        }
      } else {
        setVersusBets(vRes.updatedBets);
      }
    }

    if (failedWrites.length > 0) {
      showToast(`Could not save confirmed result for ${failedWrites[0]}. Check your connection or permissions.`);
    }

    return { soloGraded: soloRes.gradedLegCount, versusGraded: vRes.gradedSideCount, failedCount: failedWrites.length };
  };

  // Automatically confirm pending bets on user devices whenever published results arrive or update
  const autoGradingBusyRef = React.useRef(false);
  const autoGradingQueuedRef = React.useRef(false);
  const [autoGradeRetryTick, setAutoGradeRetryTick] = useState(0);
  useEffect(() => {
    if (!authReady || !user || matchResults.length === 0) return;
    if (autoGradingBusyRef.current) {
      autoGradingQueuedRef.current = true;
      return;
    }
    const soloPreview = applyMatchResultsToSlips(slips, matchResults);
    const versusPreview = applyMatchResultsToVersusBets(effectiveVersusBets, matchResults);
    if (soloPreview.changedIds.length === 0 && versusPreview.changedIds.length === 0) return;

    autoGradingBusyRef.current = true;
    autoGradingQueuedRef.current = false;
    (async () => {
      try {
        const counts = await applyResultsList(matchResults);
        if (counts.failedCount === 0 && (counts.soloGraded > 0 || counts.versusGraded > 0)) {
          showToast(
            `Confirmed ${counts.soloGraded} solo leg${counts.soloGraded === 1 ? '' : 's'} & ${counts.versusGraded} versus pick${counts.versusGraded === 1 ? '' : 's'} from official results.`
          );
        }
      } catch (err) {
        console.warn('Auto-grading from published results failed:', err);
      } finally {
        autoGradingBusyRef.current = false;
        if (autoGradingQueuedRef.current) {
          autoGradingQueuedRef.current = false;
          setAutoGradeRetryTick(t => t + 1);
        }
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, user?.uid, matchResults, slips, effectiveVersusBets, activeRoom?.id, autoGradeRetryTick]);

  const handleSyncOfficialResults = async () => {
    if (!user) {
      signInWithGoogle();
      return;
    }
    setIsSyncingResults(true);
    autoGradingBusyRef.current = true;
    try {
      const results = await fetchPublishedMatchResults();
      setMatchResults(results);
      const counts = await applyResultsList(results);
      if (counts.soloGraded === 0 && counts.versusGraded === 0) {
        showToast(`Scores up to date (${results.length} official result${results.length === 1 ? '' : 's'} checked).`);
      } else {
        showToast(`Synced scores! Graded ${counts.soloGraded} solo leg${counts.soloGraded === 1 ? '' : 's'} & ${counts.versusGraded} versus pick${counts.versusGraded === 1 ? '' : 's'}.`);
      }
    } catch (err: any) {
      showToast(err?.message || 'Could not sync official results.');
    } finally {
      autoGradingBusyRef.current = false;
      setIsSyncingResults(false);
    }
  };

  const handleAutoFetchScores = async (silent = false) => {
    if (isSyncingResults) return;
    if (!silent) setIsSyncingResults(true);
    try {
      const pendingFixtures: Array<{ fixtureId?: string; matchName: string; date: string }> = [];
      slips.forEach(s =>
        s.legs
          .filter(l => l.status === LegStatus.PENDING)
          .forEach(l => pendingFixtures.push({ fixtureId: l.fixtureId, matchName: l.matchName, date: l.date }))
      );
      effectiveVersusBets
        .filter(b => b.sideA.status === LegStatus.PENDING || b.sideB.status === LegStatus.PENDING)
        .forEach(b => pendingFixtures.push({ fixtureId: b.fixtureId, matchName: b.matchName, date: b.date }));

      if (pendingFixtures.length === 0) {
        if (!silent) showToast('No pending fixtures to check right now.');
        return;
      }

      const ranges = computeScoreFetchRanges(pendingFixtures.map(f => f.date), 3);
      const fetchedById = new Map<string, any>();
      for (const range of ranges) {
        const apiRes = await fetchOfficialScoresFromApi({
          mode: 'results',
          ...range,
          refresh: !silent,
        });
        apiRes.matches.forEach(m => {
          if (m?.id && !fetchedById.has(m.id)) {
            fetchedById.set(m.id, m);
          }
        });
      }
      const allFetched = Array.from(fetchedById.values());
      markAutoScoreCheckDone();
      const matched = matchApiResultsToFixtures(allFetched, pendingFixtures);

      if (matched.length === 0) {
        if (!silent) {
          const spanLabel = ranges.length === 1
            ? `${ranges[0].dateFrom} to ${ranges[0].dateTo}`
            : `${ranges[ranges.length - 1].dateFrom} to ${ranges[0].dateTo}`;
          showToast(
            `Checked ${allFetched.length} finished game${allFetched.length === 1 ? '' : 's'} (${spanLabel}) — no pending matches finished yet. Use Scores as backup for smaller leagues.`
          );
        }
        return;
      }

      const readyResults: MatchResult[] = matched.map(m => ({
        ...m,
        fixtureId: m.fixtureId || m.id,
        published: true,
        enteredBy: user?.uid || 'football-data.org',
        updatedAtMs: Date.now(),
      }));

      // Preserve any admin-entered corners/cards/redCard stats when merging API FT scores
      const mergeWithExisting = (apiResItem: MatchResult, existing?: MatchResult): MatchResult => {
        if (!existing) return apiResItem;
        return {
          ...existing,
          ...apiResItem,
          htHomeGoals: apiResItem.htHomeGoals ?? existing.htHomeGoals,
          htAwayGoals: apiResItem.htAwayGoals ?? existing.htAwayGoals,
          homeCorners: existing.homeCorners,
          awayCorners: existing.awayCorners,
          homeCards: existing.homeCards,
          awayCards: existing.awayCards,
          redCard: existing.redCard,
          firstTeamToScore: existing.firstTeamToScore,
          notes: existing.notes || apiResItem.notes,
        };
      };

      const mergedById = new Map<string, MatchResult>();
      matchResults.forEach(r => mergedById.set(r.id, r));
      readyResults.forEach(r => {
        const existing = mergedById.get(r.id);
        mergedById.set(r.id, mergeWithExisting(r, existing));
      });
      const mergedList = Array.from(mergedById.values());

      // If signed in as admin, publish newly fetched scores to Firebase for everyone
      if (isAdmin && user) {
        for (const r of readyResults) {
          const existing = matchResults.find(item => item.id === r.id);
          const mergedForPublish = mergeWithExisting(r, existing);
          try {
            await publishMatchResult(
              { ...mergedForPublish, fixtureId: mergedForPublish.fixtureId || mergedForPublish.id, published: true },
              user.uid,
              Boolean(existing)
            );
          } catch (err: any) {
            console.error('Failed to publish auto-fetched score:', r.matchName, err);
            if (!silent) {
              showToast(`Could not publish ${r.matchName} to everyone.`);
            }
          }
        }
        setMatchResults(mergedList);
      }

      autoGradingBusyRef.current = true;
      let counts;
      try {
        counts = await applyResultsList(mergedList);
      } finally {
        autoGradingBusyRef.current = false;
      }
      if (counts.soloGraded === 0 && counts.versusGraded === 0) {
        if (!silent) {
          showToast(
            `Matched ${matched.length} official score${matched.length === 1 ? '' : 's'} — any corners/cards/special picks can be entered in Scores.`
          );
        }
      } else {
        showToast(
          `Auto-graded ${counts.soloGraded} solo leg${counts.soloGraded === 1 ? '' : 's'} & ${counts.versusGraded} versus pick${counts.versusGraded === 1 ? '' : 's'} from football-data.org${isAdmin ? ' (published for everyone)' : ''}!`
        );
      }
    } catch (err: any) {
      const msg = err?.message || 'Auto-Fetch failed. Try Admin Score Entry as backup.';
      if (!silent || msg.includes('FOOTBALL_DATA_API_KEY')) {
        showToast(msg);
      }
    } finally {
      if (!silent) setIsSyncingResults(false);
    }
  };

  // Quietly auto-check due pending fixtures once every 15 minutes once auth has hydrated
  const autoCheckTriggeredRef = React.useRef(false);
  useEffect(() => {
    if (!authReady) return;
    if (autoCheckTriggeredRef.current) return;
    if (!shouldRunAutoScoreCheck()) return;

    const todayStr = new Date().toISOString().split('T')[0];
    const hasDueSolo = slips.some(
      s => s.legs.some(l => l.status === LegStatus.PENDING && l.date <= todayStr)
    );
    const hasDueVersus = effectiveVersusBets.some(
      b => (b.sideA.status === LegStatus.PENDING || b.sideB.status === LegStatus.PENDING) && b.date <= todayStr
    );
    if (!hasDueSolo && !hasDueVersus) return;

    autoCheckTriggeredRef.current = true;
    const timer = setTimeout(() => {
      handleAutoFetchScores(true);
    }, 2500);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady, slips.length, effectiveVersusBets.length, isAdmin, user?.uid]);

  const handleAdminPublishResult = async (
    result: Omit<MatchResult, 'enteredBy' | 'updatedAtMs'>,
    existsAlready: boolean
  ) => {
    if (!user) throw new Error('You must be signed in as admin.');
    const saved = await publishMatchResult(result, user.uid, existsAlready);
    const nextResults = [saved, ...matchResults.filter(r => r.id !== saved.id)];
    setMatchResults(prev => [saved, ...prev.filter(r => r.id !== saved.id)]);
    const counts = await applyResultsList(nextResults);
    if (counts.failedCount > 0) {
      throw new Error(`Result published, but ${counts.failedCount} bet save${counts.failedCount === 1 ? '' : 's'} failed to sync.`);
    }
    return counts;
  };

  const handleAdminDeleteResult = async (matchId: string) => {
    await deleteMatchResult(matchId);
    setMatchResults(prev => prev.filter(r => r.id !== matchId));
  };

  const handleResetVersusData = () => {
    if (activeRoom) {
      showToast('Switch to Local Only in Versus Mode to reset local data.');
      return;
    }
    triggerConfirm(
      'Reset Versus Mode Data?',
      'Are you sure you want to reset all Versus duels, stats, and player balances? Your Solo mode slips and balance will not be affected.',
      () => {
        setVersusBets([]);
        setVersusPlayers(DEFAULT_VERSUS_PLAYERS);
        setEditingVersusBet(null);
        localStorage.setItem('smartbet_versus_bets', JSON.stringify([]));
        localStorage.setItem('smartbet_versus_players', JSON.stringify(DEFAULT_VERSUS_PLAYERS));
        setShowSettings(false);
      },
      { confirmText: 'Reset Versus', isDanger: true }
    );
  };

  const switchMode = (mode: 'solo' | 'versus') => {
    setAppMode(mode);
    if (activeTab === 'create') {
      setEditingSlip(null);
      setEditingVersusBet(null);
      setActiveTab('dashboard');
    }
  };

  return (
    <div className="min-h-screen bg-background pb-20 md:pb-8 transition-colors duration-150">
      <header className="bg-surface/95 backdrop-blur-md border-b border-borderBase sticky top-0 z-50 transition-colors">
        <div className="max-w-6xl mx-auto px-3 sm:px-4 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4 lg:gap-8">
          <div className="flex items-center gap-2 shrink-0">
            <h1 className="font-display text-2xl sm:text-[26px] font-bold text-textMain tracking-tight leading-none whitespace-nowrap">
              Hot <span className={appMode === 'versus' ? 'text-red-500' : 'text-primary'}>Streak</span>
            </h1>
          </div>
          <nav className="hidden md:flex items-center gap-3.5 lg:gap-6 h-full min-w-0">
            <NavButton active={activeTab === 'dashboard'} onClick={() => setActiveTab('dashboard')} label="Overview" isVersus={appMode === 'versus'} />
            <NavButton
              active={activeTab === 'active'}
              onClick={() => setActiveTab('active')}
              label="Active"
              isVersus={appMode === 'versus'}
              badge={
                appMode === 'solo'
                  ? slips.filter(s => s.status === SlipStatus.PENDING).length
                  : effectiveVersusBets.filter(b => b.status === VersusBetStatus.PENDING).length
              }
            />
            <NavButton active={activeTab === 'stats'} onClick={() => setActiveTab('stats')} label="Analytics" isVersus={appMode === 'versus'} />
            <NavButton active={activeTab === 'settled'} onClick={() => setActiveTab('settled')} label="History" isVersus={appMode === 'versus'} />
          </nav>
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {appMode === 'solo' ? (
              <div className="hidden xl:flex items-center gap-2 pr-3 border-r border-borderBase">
                <div className="flex flex-col leading-none text-right">
                  <span className="text-[11px] text-textMuted font-medium">Balance</span>
                  <span className="font-display text-lg font-bold text-textMain tabular-nums">{CURRENCY_SYMBOLS[currency]}{bankroll.toFixed(2)}</span>
                </div>
              </div>
            ) : (
              <div className="hidden xl:flex items-center gap-2 bg-red-500/5 border border-red-500/25 px-2.5 py-1.5 rounded-lg">
                <div className="bg-red-500/20 text-red-500 p-1 rounded"><Swords size={14} /></div>
                <div className="flex flex-col leading-none">
                  <span className="text-[10px] text-red-500/80 font-bold uppercase">Versus Balances</span>
                  <span className="text-xs font-bold text-textMain font-mono tabular-nums truncate max-w-[180px]">
                    {effectiveVersusPlayers.slice(0, 2).map((p, idx) => {
                      const { currentBalance } = calculateVersusPlayerBalance(p, effectiveVersusBets);
                      return `${idx > 0 ? ' · ' : ''}${p.name}: ${CURRENCY_SYMBOLS[currency]}${currentBalance.toFixed(0)}`;
                    }).join('')}
                  </span>
                </div>
              </div>
            )}
            <div className="flex items-center gap-2">
              {isAdmin && (
                <button
                  onClick={() => setShowAdminScores(true)}
                  className="p-2 sm:px-3 sm:py-2 rounded-lg bg-orange-500/15 border border-orange-500/30 text-orange-600 dark:text-orange-400 hover:bg-orange-500/25 text-xs font-bold flex items-center gap-1.5 transition-colors"
                  title="Admin Score Entry (Zero-AI grading)"
                >
                  <ClipboardCheck size={16} />
                  <span className="hidden lg:inline">Scores</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  if (appMode === 'solo') {
                    setEditingSlip(null);
                  } else {
                    setEditingVersusBet(null);
                  }
                  setActiveTab('create');
                }}
                className={`flex ${appMode === 'versus' ? 'bg-red-600 hover:bg-red-700' : 'bg-primary hover:bg-blue-700'} text-white px-2.5 sm:px-3 lg:px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold items-center gap-1.5 transition-colors whitespace-nowrap shrink-0`}
                title={appMode === 'solo' ? 'Add New Bet' : 'New Duel'}
              >
                <PlusCircle size={16} className="shrink-0" />
                <span className="hidden sm:inline">{appMode === 'solo' ? 'Add New Bet' : 'New Duel'}</span>
              </button>
              {user ? (
                <button
                  onClick={signOutUser}
                  className="p-2 rounded-lg bg-inputBg border border-borderBase text-textMuted hover:text-textMain transition-colors flex items-center gap-1.5 text-xs font-bold"
                  title={`Signed in as ${user.displayName || 'Player'} — Click to sign out`}
                >
                  {user.photoURL ? (
                    <img src={user.photoURL} alt="" className="w-5 h-5 rounded-full" />
                  ) : (
                    <User size={16} />
                  )}
                  <LogOut size={14} className="hidden sm:inline" />
                </button>
              ) : (
                <button
                  onClick={signInWithGoogle}
                  className="px-3 py-2 rounded-lg bg-inputBg border border-borderBase hover:border-primary/40 text-textMain text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  title="Sign in with Google to sync & play Versus online"
                >
                  <LogIn size={15} />
                  <span className="hidden sm:inline">Sign In</span>
                </button>
              )}
              <button onClick={() => setShowSettings(true)} className="p-2 rounded-lg text-textMuted hover:text-textMain hover:bg-inputBg transition-colors" aria-label="Settings"><SettingsIcon size={18} /></button>
            </div>
          </div>
        </div>
      </header>

      {showSettings && (
        <div className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-surface border border-borderBase rounded-xl w-full max-w-md overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-5 py-4 border-b border-borderBase flex justify-between items-center">
               <h3 className="font-semibold text-textMain flex items-center gap-2">
                 <SettingsIcon size={16} className="text-textMuted" />
                 {appMode === 'solo' ? 'Solo Settings' : 'Versus Settings'}
               </h3>
               <button onClick={() => setShowSettings(false)} className="text-textMuted hover:text-textMain"><X size={20} /></button>
            </div>
            <div className="p-6 space-y-6 overflow-y-auto">
               {appMode === 'solo' ? (
                 <div className="space-y-3">
                   <div className="flex justify-between items-center">
                     <span className="text-textMain font-medium flex items-center gap-2"><Wallet size={16} className="text-primary" /> Solo Balance</span>
                     {!isEditingBalance && <button onClick={() => setIsEditingBalance(true)} className="text-[10px] font-bold text-primary hover:underline uppercase tracking-wider">Edit Manually</button>}
                   </div>
                   {isEditingBalance ? (
                     <div className="flex gap-2 animate-fade-in">
                       <div className="relative flex-1">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-textMuted font-bold">{CURRENCY_SYMBOLS[currency]}</span>
                          <input type="number" value={balanceInput} onChange={(e) => setBalanceInput(e.target.value)} className="w-full bg-inputBg border border-primary rounded-lg pl-8 pr-3 py-2 text-textMain font-bold focus:outline-none" autoFocus />
                       </div>
                       <button onClick={handleSetBalance} className="bg-primary text-white p-2 rounded-lg hover:bg-blue-600 transition-colors"><Check size={20} /></button>
                       <button onClick={() => setIsEditingBalance(false)} className="bg-inputBg border border-borderBase text-textMuted p-2 rounded-lg hover:text-textMain transition-colors"><X size={20} /></button>
                     </div>
                   ) : (
                     <div className="flex items-center justify-between bg-inputBg p-3 rounded-lg border border-borderBase"><span className="text-lg font-bold text-textMain font-mono tabular-nums">{CURRENCY_SYMBOLS[currency]}{bankroll.toFixed(2)}</span></div>
                   )}
                 </div>
               ) : (
                 <div className="space-y-3">
                   <span className="text-textMain font-medium flex items-center gap-2"><Swords size={16} className="text-red-500" /> {activeRoom ? `${activeRoom.name} Players & Balances` : 'Versus Players & Balances'}</span>
                   <div className="space-y-2">
                     {effectiveVersusPlayers.map(player => {
                       const { currentBalance } = calculateVersusPlayerBalance(player, effectiveVersusBets);
                       const canEditBal = !activeRoom || (Boolean(user) && (isAdmin || activeRoom.ownerId === user?.uid));
                       const canEditName = !activeRoom || canEditBal || player.id === user?.uid;
                       return (
                         <div key={player.id} className="flex items-center justify-between gap-2 bg-inputBg p-2.5 rounded-lg border border-borderBase">
                           <input
                             type="text"
                             value={player.name}
                             disabled={!canEditName}
                             onChange={(e) => handleRenameVersusPlayer(player.id, e.target.value)}
                             className="bg-transparent text-sm font-bold text-textMain focus:outline-none border-b border-transparent focus:border-red-500 w-28 disabled:opacity-70"
                           />
                           <div className="flex items-center gap-1.5">
                             <span className="text-xs text-textMuted font-bold">{CURRENCY_SYMBOLS[currency]}</span>
                             <input
                               type="number"
                               disabled={!canEditBal}
                               value={Number(currentBalance.toFixed(2))}
                               onChange={(e) => {
                                 const val = parseFloat(e.target.value);
                                 if (!isNaN(val)) handleSetVersusPlayerBalance(player.id, val);
                               }}
                               className="w-24 bg-surface border border-borderBase rounded px-2 py-1 text-sm font-mono font-bold text-textMain text-right focus:outline-none focus:border-red-500 disabled:opacity-70"
                             />
                           </div>
                         </div>
                       );
                     })}
                   </div>
                   {activeRoom ? (
                     <p className="text-xs text-textMuted bg-inputBg border border-borderBase rounded-lg p-2.5">
                       Share room code <span className="font-mono font-bold text-red-500">{activeRoom.code}</span> so friends can join with Google Sign-In.
                     </p>
                   ) : (
                     <div className="flex gap-2">
                       <input
                         type="text"
                         placeholder="Add friend name..."
                         value={newVersusPlayerInput}
                         onChange={(e) => setNewVersusPlayerInput(e.target.value)}
                         onKeyDown={(e) => {
                           if (e.key === 'Enter' && newVersusPlayerInput.trim()) {
                             handleAddVersusPlayer(newVersusPlayerInput);
                             setNewVersusPlayerInput('');
                           }
                         }}
                         className="flex-1 bg-inputBg border border-borderBase rounded-lg px-3 py-2 text-sm text-textMain focus:outline-none focus:border-red-500"
                       />
                       <button
                         onClick={() => {
                           if (newVersusPlayerInput.trim()) {
                             handleAddVersusPlayer(newVersusPlayerInput);
                             setNewVersusPlayerInput('');
                           }
                         }}
                         className="bg-red-600 text-white p-2 rounded-lg hover:bg-red-500 transition-colors"
                       >
                         <Plus size={20} />
                       </button>
                     </div>
                   )}
                 </div>
               )}

               <div className="flex items-center justify-between">
                 <span className="text-textMain font-medium">Appearance</span>
                 <div className="flex bg-inputBg rounded-lg p-1 border border-borderBase">
                    <button onClick={() => setTheme('light')} className={`p-2 rounded flex items-center gap-2 text-xs font-bold transition-all ${theme === 'light' ? `bg-surface shadow ${appMode === 'versus' ? 'text-red-500' : 'text-primary'}` : 'text-textMuted'}`}><Sun size={14} /> Light</button>
                    <button onClick={() => setTheme('dark')} className={`p-2 rounded flex items-center gap-2 text-xs font-bold transition-all ${theme === 'dark' ? `bg-surface shadow ${appMode === 'versus' ? 'text-red-500' : 'text-primary'}` : 'text-textMuted'}`}><Moon size={14} /> Dark</button>
                 </div>
               </div>
               <div className="flex items-center justify-between">
                 <span className="text-textMain font-medium">Currency</span>
                 <select value={currency} onChange={(e) => setCurrency(e.target.value as Currency)} className={`bg-inputBg border border-borderBase rounded-lg px-3 py-1.5 text-textMain text-sm focus:outline-none ${appMode === 'versus' ? 'focus:border-red-500' : 'focus:border-primary'}`}>
                   <option value="ZAR">ZAR (R)</option><option value="USD">USD ($)</option><option value="GBP">GBP (£)</option><option value="EUR">EUR (€)</option>
                 </select>
               </div>

               <div className="space-y-3 pt-4 border-t border-borderBase">
                  <span className="text-textMain font-medium flex items-center gap-2"><Trophy size={16} className={appMode === 'versus' ? 'text-red-500' : 'text-primary'} /> Manage Leagues</span>
                  <div className="flex gap-2">
                    <input type="text" placeholder="e.g. Champions League" value={newLeagueInput} onChange={(e) => setNewLeagueInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handleAddLeague()} className={`flex-1 bg-inputBg border border-borderBase rounded-lg px-3 py-2 text-sm text-textMain focus:outline-none ${appMode === 'versus' ? 'focus:border-red-500' : 'focus:border-primary'}`} />
                    <button onClick={handleAddLeague} className={`${appMode === 'versus' ? 'bg-red-600 hover:bg-red-500' : 'bg-primary hover:bg-blue-600'} text-white p-2 rounded-lg transition-colors`}><Plus size={20} /></button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {customLeagues.map(league => (
                      <div key={league} className="flex items-center gap-1 bg-inputBg border border-borderBase px-3 py-1 rounded-full text-xs text-textMain group">{league}<button onClick={() => handleRemoveLeague(league)} className="text-textMuted hover:text-danger ml-1"><X size={12} /></button></div>
                    ))}
                  </div>
               </div>
               {appMode === 'solo' && (
                 <div className="space-y-3 pt-4 border-t border-borderBase">
                    <span className="text-textMain font-medium flex items-center gap-2"><FolderOpen size={16} /> Manage Folders</span>
                    <div className="bg-background/50 rounded-lg border border-borderBase p-2 max-h-48 overflow-y-auto space-y-2">
                      {uniqueFolders.length === 0 ? <p className="text-xs text-textMuted italic text-center py-2">No folders yet.</p> : uniqueFolders.map(folder => <FolderRow key={folder} name={folder} onRename={handleRenameFolder} onDelete={handleDeleteFolder} />)}
                    </div>
                 </div>
               )}
               <div className="border-t border-borderBase pt-6">
                 {appMode === 'solo' ? (
                   <button onClick={handleResetStats} className="w-full py-3 rounded-lg border border-danger/30 text-danger hover:bg-danger hover:text-white transition-all font-bold flex items-center justify-center gap-2"><Trash2 size={18} /> Reset Solo Data</button>
                 ) : (
                   <button onClick={handleResetVersusData} className="w-full py-3 rounded-lg border border-danger/30 text-danger hover:bg-danger hover:text-white transition-all font-bold flex items-center justify-center gap-2"><Trash2 size={18} /> Reset Versus Data</button>
                 )}
               </div>
            </div>
          </div>
        </div>
      )}

      <div className="md:hidden fixed bottom-0 left-0 right-0 bg-surface/95 backdrop-blur-md border-t border-borderBase z-40 px-2 py-1.5 grid grid-cols-5 items-center">
        <MobileNavButton active={activeTab === 'dashboard'} onClick={() => setActiveTab('dashboard')} icon={LayoutDashboard} label="Overview" isVersus={appMode === 'versus'} />
        <MobileNavButton
          active={activeTab === 'active'}
          onClick={() => setActiveTab('active')}
          icon={Wallet}
          label="Active"
          isVersus={appMode === 'versus'}
          badge={
            appMode === 'solo'
              ? slips.filter(s => s.status === SlipStatus.PENDING).length
              : effectiveVersusBets.filter(b => b.status === VersusBetStatus.PENDING).length
          }
        />
        <button
          type="button"
          onClick={() => {
            if (appMode === 'solo') setEditingSlip(null);
            else setEditingVersusBet(null);
            setActiveTab('create');
          }}
          className="flex flex-col items-center justify-center py-0.5 min-h-[44px] gap-1 transition-colors"
          aria-label={appMode === 'solo' ? 'New Bet' : 'New Duel'}
        >
          <span
            className={`w-9 h-7 rounded-lg flex items-center justify-center text-white transition-colors ${
              appMode === 'versus'
                ? activeTab === 'create' ? 'bg-red-700' : 'bg-red-600'
                : activeTab === 'create' ? 'bg-blue-700' : 'bg-primary'
            }`}
          >
            <PlusCircle size={18} strokeWidth={2.2} />
          </span>
          <span
            className={`text-[10px] font-semibold leading-none whitespace-nowrap ${
              activeTab === 'create'
                ? appMode === 'versus' ? 'text-red-500' : 'text-primary'
                : 'text-textMain'
            }`}
          >
            {appMode === 'solo' ? 'New Bet' : 'New Duel'}
          </span>
        </button>
        <MobileNavButton active={activeTab === 'stats'} onClick={() => setActiveTab('stats')} icon={BarChart3} label="Analytics" isVersus={appMode === 'versus'} />
        <MobileNavButton active={activeTab === 'settled'} onClick={() => setActiveTab('settled')} icon={History} label="History" isVersus={appMode === 'versus'} />
      </div>

      <main className="max-w-5xl mx-auto px-4 py-4 sm:py-8">
        {/* Workspace Mode Switcher: Solo vs Versus */}
        <div className="mb-4 sm:mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 sm:pb-4 sm:border-b border-borderBase">
          <div className="grid grid-cols-2 sm:inline-flex p-1 rounded-lg bg-surface border border-borderBase w-full sm:w-auto">
            <button
              type="button"
              onClick={() => switchMode('solo')}
              className={`px-3 sm:px-4 py-1.5 rounded-md text-sm font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
                appMode === 'solo'
                  ? 'bg-primary text-white'
                  : 'text-textMuted hover:text-textMain'
              }`}
            >
              <User size={15} />
              Solo Mode
            </button>
            <button
              type="button"
              onClick={() => switchMode('versus')}
              className={`px-3 sm:px-4 py-1.5 rounded-md text-sm font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
                appMode === 'versus'
                  ? 'bg-red-600 text-white'
                  : 'text-textMuted hover:text-red-500'
              }`}
            >
              <Swords size={15} />
              Versus Mode
            </button>
          </div>

          <div className={`hidden sm:block text-xs ${appMode === 'versus' ? 'text-red-600 dark:text-red-400 font-medium' : 'text-textMuted'}`}>
            {appMode === 'solo'
              ? 'Personal bet slips, bankroll, and performance tracking'
              : activeRoom
              ? `Online Room: ${activeRoom.name} · Live synced across devices`
              : 'Head-to-head friend duels · Winner takes the friend\'s bet portion'}
          </div>
        </div>

        {authError && (
          <div className="mb-5 p-3.5 rounded-xl border border-danger/30 bg-danger/10 text-textMain text-xs flex items-center justify-between gap-3">
            <span>{authError}</span>
            <button onClick={clearAuthError} className="text-textMuted hover:text-textMain shrink-0"><X size={14} /></button>
          </div>
        )}

        {syncToast && (
          <div className="mb-5 p-3.5 rounded-xl border border-success/30 bg-success/10 text-success text-xs font-semibold flex items-center justify-between gap-3 animate-fade-in">
            <span className="flex items-center gap-2"><CheckCircle2 size={15} className="shrink-0" /> {syncToast}</span>
            <button onClick={() => setSyncToast(null)} className="opacity-70 hover:opacity-100 shrink-0"><X size={14} /></button>
          </div>
        )}

        {appMode === 'solo' ? (
          <>
            {uniqueFolders.length > 0 && activeTab !== 'create' && (
              <div className="mb-6 overflow-x-auto pb-2 scrollbar-hide">
                 <div className="flex gap-2">
                   <button onClick={() => setSelectedFolder('All')} className={`px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap border transition-all ${selectedFolder === 'All' ? 'bg-primary text-white border-primary' : 'bg-surface text-textMuted border-borderBase hover:bg-inputBg'}`}>All Bets</button>
                   {uniqueFolders.map(folder => (
                     <button key={folder} onClick={() => setSelectedFolder(folder)} className={`px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap border flex items-center gap-2 transition-all ${selectedFolder === folder ? 'bg-primary text-white border-primary' : 'bg-surface text-textMuted border-borderBase hover:bg-inputBg'}`}><FolderOpen size={14} /> {folder}</button>
                   ))}
                 </div>
              </div>
            )}

            {activeTab === 'dashboard' && (
              <div className="space-y-8 animate-fade-in">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                   <StatsCard title="Virtual Balance" value={bankroll.toFixed(2)} isMoney currency={currency} icon={Coins} color="text-success" hideIcon />
                   <StatsCard title="Net Profit" value={stats.profit.toFixed(2)} isMoney currency={currency} icon={Wallet} color={stats.profit >= 0 ? 'text-success' : 'text-danger'} hideIcon />
                   <StatsCard title="Win Rate" value={`${stats.winRate.toFixed(1)}%`} icon={Trophy} color="text-warning" hideIcon />
                   <StatsCard title="ROI" value={`${stats.roi.toFixed(1)}%`} icon={TrendingUp} color={stats.roi >= 0 ? 'text-success' : 'text-danger'} hideIcon />
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                  <div className="lg:col-span-2 space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <h2 className="text-xl font-bold text-textMain flex items-center gap-2 min-w-0">
                        <History className="text-textMuted shrink-0" size={20} />
                        <span className="truncate">Recent Activity</span>
                      </h2>
                    </div>
                    <SlipList slips={slips.filter(s => selectedFolder === 'All' || s.folder === selectedFolder).slice(0, 5)} onUpdateSlip={handleUpdateSlip} onEditSlip={handleEditSlip} onDeleteSlip={handleDeleteSlip} currency={currency} />
                  </div>
                  <div className="space-y-6">
                     <div className="bg-surface p-6 rounded-xl border border-borderBase">
                        <h3 className="text-textMain font-bold mb-4">Accuracy</h3>
                        <div className="space-y-4">
                           <div className="flex justify-between text-sm"><span className="text-textMuted">Wins</span><span className="text-success font-bold">{stats.wins}</span></div>
                           <div className="w-full bg-inputBg rounded-full h-2"><div className="bg-success h-2 rounded-full" style={{ width: `${stats.totalSlips ? (stats.wins/stats.totalSlips)*100 : 0}%` }}></div></div>
                           <div className="flex justify-between text-sm"><span className="text-textMuted">Losses</span><span className="text-danger font-bold">{stats.losses}</span></div>
                            <div className="w-full bg-inputBg rounded-full h-2"><div className="bg-danger h-2 rounded-full" style={{ width: `${stats.totalSlips ? (stats.losses/stats.totalSlips)*100 : 0}%` }}></div></div>
                        </div>
                     </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'create' && (
              <div className="max-w-3xl mx-auto animate-fade-in">
                 <NewSlipForm initialData={editingSlip || undefined} onSave={handleSaveSlip} onCancel={() => { setEditingSlip(null); setActiveTab('dashboard'); }} currency={currency} availableFolders={uniqueFolders} availableLeagues={customLeagues} />
              </div>
            )}

            {activeTab === 'stats' && <StatisticsPanel slips={slips.filter(s => selectedFolder === 'All' || s.folder === selectedFolder)} currency={currency} startingBalance={startingBalance} />}
            {activeTab === 'active' && (
              <div className="space-y-4 animate-fade-in">
                <div className="flex flex-wrap justify-between items-center gap-2 mb-6">
                  <h2 className="text-xl font-bold text-textMain">Active Slips</h2>
                  <div className="flex flex-wrap items-center gap-2">
                    {slips.some(s => s.legs.some(l => l.status === LegStatus.PENDING)) && (
                      <button
                        type="button"
                        onClick={() => handleAutoFetchScores(false)}
                        disabled={isSyncingResults}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-primary text-white hover:bg-blue-700 disabled:opacity-50 transition-colors"
                        title="Automatically fetch finished FT/HT scores from football-data.org (zero AI)"
                      >
                        <CloudDownload size={13} />
                        {isSyncingResults ? "Fetching..." : "Auto-Fetch Scores"}
                      </button>
                    )}
                    {user && slips.some(s => s.legs.some(l => l.status === LegStatus.PENDING)) && (
                      <button
                        type="button"
                        onClick={handleSyncOfficialResults}
                        disabled={isSyncingResults}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-success/10 border border-success/25 text-success hover:bg-success/20 disabled:opacity-50 transition-all shadow-sm"
                        title="Apply published official match scores (zero AI)"
                      >
                        <ClipboardCheck size={12} className={isSyncingResults ? "animate-spin" : ""} />
                        {isSyncingResults ? "Syncing..." : "Sync Scores"}
                      </button>
                    )}
                  </div>
                </div>
                <SlipList slips={slips.filter(s => s.status === SlipStatus.PENDING && (selectedFolder === 'All' || s.folder === selectedFolder))} onUpdateSlip={handleUpdateSlip} onEditSlip={handleEditSlip} onDeleteSlip={handleDeleteSlip} currency={currency} />
              </div>
            )}
            {activeTab === 'settled' && <div className="space-y-4 animate-fade-in"><h2 className="text-xl font-bold text-textMain mb-6">History</h2><SlipList slips={slips.filter(s => s.status !== SlipStatus.PENDING && (selectedFolder === 'All' || s.folder === selectedFolder))} onUpdateSlip={handleUpdateSlip} onEditSlip={handleEditSlip} onDeleteSlip={handleDeleteSlip} currency={currency} /></div>}
          </>
        ) : (
          <>
            <OnlineRoomBar
              isSignedIn={Boolean(user)}
              onSignIn={signInWithGoogle}
              activeRoom={activeRoom}
              roomLinks={roomLinks}
              memberCount={onlineMembers.length}
              currency={currency}
              defaultStartingBalance={STARTING_BALANCE}
              onCreateRoom={handleCreateRoom}
              onJoinRoom={handleJoinRoom}
              onSelectRoom={(id) => setActiveRoomId(id)}
            />

            {activeTab === 'dashboard' && (
              <VersusDashboard
                bets={effectiveVersusBets}
                players={effectiveVersusPlayers}
                currency={currency}
                onUpdateBet={handleUpdateVersusBet}
                onEditBet={handleEditVersusBet}
                onDeleteBet={handleDeleteVersusBet}
                onNewDuel={() => {
                  setEditingVersusBet(null);
                  setActiveTab('create');
                }}
                onViewAllDuels={() => setActiveTab('active')}
                onRenamePlayer={handleRenameVersusPlayer}
                onSetPlayerBalance={handleSetVersusPlayerBalance}
                onAddPlayer={handleAddVersusPlayer}
              />
            )}

            {activeTab === 'create' && (
              <div className="max-w-3xl mx-auto animate-fade-in">
                <NewVersusBetForm
                  initialData={editingVersusBet || undefined}
                  players={effectiveVersusPlayers}
                  allBets={effectiveVersusBets}
                  currency={currency}
                  availableLeagues={customLeagues}
                  onSave={handleSaveVersusBet}
                  onSaveMany={handleSaveMultipleVersusBets}
                  onAddPlayer={handleAddVersusPlayer}
                  onCancel={() => {
                    setEditingVersusBet(null);
                    setActiveTab('dashboard');
                  }}
                />
              </div>
            )}

            {activeTab === 'stats' && (
              <VersusStatsPanel
                bets={effectiveVersusBets}
                players={effectiveVersusPlayers}
                currency={currency}
                onRenamePlayer={handleRenameVersusPlayer}
                onSetPlayerBalance={handleSetVersusPlayerBalance}
                onAddPlayer={handleAddVersusPlayer}
              />
            )}

            {activeTab === 'active' && (
              <div className="space-y-4 animate-fade-in">
                <div className="flex flex-wrap justify-between items-center gap-2 mb-6">
                  <h2 className="text-xl font-bold text-textMain">Active Duels</h2>
                  <div className="flex flex-wrap items-center gap-2">
                    {effectiveVersusBets.some(b => b.status === VersusBetStatus.PENDING) && (
                      <button
                        type="button"
                        onClick={() => handleAutoFetchScores(false)}
                        disabled={isSyncingResults}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-600 text-white hover:bg-red-700 disabled:opacity-50 transition-colors"
                        title="Automatically fetch finished FT/HT scores from football-data.org (zero AI)"
                      >
                        <CloudDownload size={13} />
                        {isSyncingResults ? "Fetching..." : "Auto-Fetch Scores"}
                      </button>
                    )}
                    {user && effectiveVersusBets.some(b => b.status === VersusBetStatus.PENDING) && (
                      <button
                        type="button"
                        onClick={handleSyncOfficialResults}
                        disabled={isSyncingResults}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-success/10 border border-success/25 text-success hover:bg-success/20 disabled:opacity-50 transition-all shadow-sm"
                        title="Apply published official match scores (zero AI)"
                      >
                        <ClipboardCheck size={12} className={isSyncingResults ? "animate-spin" : ""} />
                        {isSyncingResults ? "Syncing..." : "Sync Scores"}
                      </button>
                    )}
                  </div>
                </div>
                <VersusBetList
                  bets={effectiveVersusBets.filter(b => b.status === VersusBetStatus.PENDING)}
                  players={effectiveVersusPlayers}
                  currency={currency}
                  onUpdateBet={handleUpdateVersusBet}
                  onEditBet={handleEditVersusBet}
                  onDeleteBet={handleDeleteVersusBet}
                />
              </div>
            )}

            {activeTab === 'settled' && (
              <div className="space-y-4 animate-fade-in">
                <h2 className="text-xl font-bold text-textMain mb-6">Duel History</h2>
                <VersusBetList
                  bets={effectiveVersusBets.filter(b => b.status !== VersusBetStatus.PENDING)}
                  players={effectiveVersusPlayers}
                  currency={currency}
                  onUpdateBet={handleUpdateVersusBet}
                  onEditBet={handleEditVersusBet}
                  onDeleteBet={handleDeleteVersusBet}
                />
              </div>
            )}
          </>
        )}
      </main>

      <AdminScoreModal
        isOpen={showAdminScores}
        onClose={() => setShowAdminScores(false)}
        slips={slips}
        versusBets={effectiveVersusBets}
        results={matchResults}
        onPublishResult={handleAdminPublishResult}
        onDeleteResult={handleAdminDeleteResult}
      />

      {confirmDialog && confirmDialog.isOpen && (
        <div className="fixed inset-0 z-[200] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-surface border border-borderBase rounded-xl w-full max-w-sm overflow-hidden p-6 space-y-4 animate-fade-in">
            <div className="flex items-center gap-3">
              <AlertTriangle size={20} className={confirmDialog.isDanger ? 'text-danger shrink-0' : 'text-primary shrink-0'} />
              <h3 className="font-semibold text-textMain text-base">{confirmDialog.title}</h3>
            </div>
            <p className="text-sm text-textMuted leading-relaxed">
              {confirmDialog.message}
            </p>
            <div className="flex gap-2.5 justify-end pt-2">
              <button
                onClick={() => setConfirmDialog(null)}
                className="px-4 py-2 rounded-lg bg-inputBg border border-borderBase text-textMuted hover:text-textMain text-sm font-medium transition-colors"
              >
                {confirmDialog.cancelText}
              </button>
              <button
                onClick={confirmDialog.onConfirm}
                className={`px-4 py-2 rounded-lg text-white text-sm font-semibold transition-colors ${
                  confirmDialog.isDanger
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-primary hover:bg-blue-700'
                }`}
              >
                {confirmDialog.confirmText}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const FolderRow = ({ name, onRename, onDelete }: any) => {
  const [isEditing, setIsEditing] = useState(false);
  const [val, setVal] = useState(name);
  const handleSave = () => { if (val.trim() && val.trim() !== name) onRename(name, val); setIsEditing(false); };
  if (isEditing) return <div className="flex gap-2 items-center bg-inputBg p-2 rounded border border-primary"><input className="flex-1 bg-transparent border-none outline-none text-sm text-textMain" value={val} onChange={e => setVal(e.target.value)} autoFocus onKeyDown={(e) => { if (e.key === 'Enter') handleSave(); if (e.key === 'Escape') { setIsEditing(false); setVal(name); }}} /><button onClick={handleSave} className="text-success hover:bg-success/10 p-1 rounded"><Check size={14}/></button><button onClick={() => { setIsEditing(false); setVal(name); }} className="text-danger hover:bg-danger/10 p-1 rounded"><X size={14}/></button></div>;
  return <div className="flex justify-between items-center bg-inputBg p-2 rounded border border-borderBase hover:border-textMuted transition-colors group"><span className="text-sm text-textMain">{name}</span><div className="flex gap-2 opacity-60 group-hover:opacity-100 transition-opacity"><button onClick={() => setIsEditing(true)} className="text-textMuted hover:text-primary p-1"><Edit2 size={14}/></button><button onClick={() => onDelete(name)} className="text-textMuted hover:text-danger p-1"><Trash2 size={14}/></button></div></div>;
};

const NavButton = ({ active, onClick, label, badge, isVersus }: any) => (
  <button
    onClick={onClick}
    className={`relative h-full px-1 text-sm font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 border-b-2 transition-colors ${
      active
        ? `text-textMain ${isVersus ? 'border-red-500' : 'border-primary'}`
        : 'text-textMuted border-transparent hover:text-textMain'
    }`}
  >
    <span>{label}</span>
    {badge > 0 && (
      <span className={`font-mono text-[11px] font-semibold tabular-nums ${isVersus ? 'text-red-500' : 'text-primary'}`}>
        {badge}
      </span>
    )}
  </button>
);

const MobileNavButton = ({ active, onClick, icon: Icon, label, badge, isVersus }: any) => (
  <button
    onClick={onClick}
    className={`flex flex-col items-center justify-center py-1 min-h-[44px] gap-0.5 transition-colors ${
      active ? (isVersus ? 'text-red-500' : 'text-primary') : 'text-textMuted'
    }`}
  >
    <div className="relative">
      <Icon size={20} strokeWidth={active ? 2.2 : 1.8} />
      {badge > 0 && (
        <span className={`absolute -top-1 -right-2 ${isVersus ? 'bg-red-600' : 'bg-primary'} text-white text-[9px] font-mono font-bold min-w-[15px] h-[15px] px-1 flex items-center justify-center rounded-full`}>
          {badge}
        </span>
      )}
    </div>
    <span className="text-[10px] font-medium leading-none">{label}</span>
  </button>
);

export default App;
