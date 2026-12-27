import React, { useState } from 'react';
import {
  Users,
  Copy,
  Check,
  Plus,
  LogIn,
  Globe,
  HardDrive,
  X,
  ChevronDown,
} from 'lucide-react';
import { RoomLink, VersusRoomMeta } from '../services/cloudSyncService';
import { Currency, CURRENCY_SYMBOLS } from '../types';

interface OnlineRoomBarProps {
  isSignedIn: boolean;
  onSignIn: () => void;
  activeRoom: VersusRoomMeta | null;
  roomLinks: RoomLink[];
  memberCount: number;
  currency: Currency;
  defaultStartingBalance: number;
  onCreateRoom: (roomName: string, startingBalance: number) => Promise<void>;
  onJoinRoom: (roomCode: string) => Promise<void>;
  onSelectRoom: (roomId: string | null) => void;
}

export const OnlineRoomBar: React.FC<OnlineRoomBarProps> = ({
  isSignedIn,
  onSignIn,
  activeRoom,
  roomLinks,
  memberCount,
  currency,
  defaultStartingBalance,
  onCreateRoom,
  onJoinRoom,
  onSelectRoom,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [tab, setTab] = useState<'rooms' | 'create' | 'join'>('rooms');
  const [roomName, setRoomName] = useState('');
  const [startBal, setStartBal] = useState(String(defaultStartingBalance));
  const [joinCode, setJoinCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const openModal = (initialTab: 'rooms' | 'create' | 'join') => {
    setError(null);
    setTab(initialTab);
    setModalOpen(true);
  };

  const handleCopyCode = () => {
    if (!activeRoom) return;
    navigator.clipboard?.writeText(activeRoom.code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const submitCreate = async () => {
    setError(null);
    if (roomName.trim().length < 2) {
      setError('Enter a room name (at least 2 characters).');
      return;
    }
    const bal = parseFloat(startBal);
    if (isNaN(bal) || bal < 1) {
      setError('Starting balance must be at least 1.');
      return;
    }
    setBusy(true);
    try {
      await onCreateRoom(roomName.trim(), bal);
      setRoomName('');
      setModalOpen(false);
    } catch (e: any) {
      setError(e?.message || 'Failed to create room.');
    } finally {
      setBusy(false);
    }
  };

  const submitJoin = async () => {
    setError(null);
    if (joinCode.trim().length < 4) {
      setError('Enter the 6-character invite code.');
      return;
    }
    setBusy(true);
    try {
      await onJoinRoom(joinCode.trim().toUpperCase());
      setJoinCode('');
      setModalOpen(false);
    } catch (e: any) {
      setError(e?.message || 'Failed to join room.');
    } finally {
      setBusy(false);
    }
  };

  if (!isSignedIn) {
    return (
      <div className="mb-6 p-4 rounded-xl bg-surface border border-red-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-lg bg-red-500/10 text-red-500 shrink-0">
            <Globe size={18} />
          </div>
          <div>
            <h3 className="text-sm font-bold text-textMain">Take Versus Mode Online</h3>
            <p className="text-xs text-textMuted mt-0.5">
              Sign in with Google to create or join a friend room with a shared invite code, live balances, and admin-settled scores.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onSignIn}
          className="px-4 py-2 rounded-lg bg-gradient-to-r from-red-600 to-orange-500 hover:from-red-500 hover:to-orange-400 text-white text-xs font-bold flex items-center gap-2 transition-all shadow-md shadow-red-600/20 whitespace-nowrap self-start sm:self-center"
        >
          <LogIn size={14} /> Sign in with Google
        </button>
      </div>
    );
  }

  return (
    <>
      <div className="mb-4 sm:mb-6 px-3.5 py-3 sm:p-4 rounded-xl bg-surface border border-red-500/25">
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className={`p-2 rounded-lg shrink-0 ${activeRoom ? 'bg-red-500/15 text-red-500' : 'bg-inputBg text-textMuted'}`}>
              {activeRoom ? <Globe size={16} /> : <HardDrive size={16} />}
            </div>

            <div className="space-y-0.5 min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-sm font-bold text-textMain truncate">
                  {activeRoom ? activeRoom.name : 'Local Versus'}
                </span>
                {activeRoom && (
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-[11px] font-mono font-bold hover:bg-red-500/20 transition-colors"
                    title="Copy room invite code to share with friends"
                  >
                    {activeRoom.code}
                    {copied ? <Check size={11} /> : <Copy size={11} />}
                  </button>
                )}
              </div>
              <div className="text-[11px] sm:text-xs text-textMuted flex items-center gap-2">
                {activeRoom ? (
                  <>
                    <span className="inline-flex items-center gap-1">
                      <Users size={11} /> {memberCount} player{memberCount === 1 ? '' : 's'}
                    </span>
                    <span aria-hidden="true" className="hidden sm:inline">·</span>
                    <span className="hidden sm:inline">Share code to invite friends</span>
                  </>
                ) : (
                  <span className="truncate">Tap Rooms to go online</span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => openModal(roomLinks.length > 0 ? 'rooms' : 'create')}
            className="px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-lg bg-inputBg border border-red-500/30 hover:border-red-500 text-textMain text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <Users size={13} className="text-red-500" />
            <span>Rooms</span>
            <ChevronDown size={13} className="text-textMuted" />
          </button>
        </div>
      </div>

      {modalOpen && (
        <div
          className="fixed inset-0 z-[100] bg-background/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="bg-surface border border-red-500/30 rounded-xl shadow-2xl w-full max-w-md overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 border-b border-borderBase flex items-center justify-between bg-inputBg">
              <h3 className="font-bold text-textMain flex items-center gap-2">
                <Globe size={18} className="text-red-500" />
                Versus Rooms
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-textMuted hover:text-textMain p-1 rounded-lg"
                aria-label="Close rooms modal"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-4 space-y-4">
              {/* Modal Tabs */}
              <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-inputBg border border-borderBase">
                <button
                  type="button"
                  onClick={() => { setError(null); setTab('rooms'); }}
                  className={`py-1.5 rounded-md text-xs font-bold transition-colors ${
                    tab === 'rooms' ? 'bg-surface text-red-600 dark:text-red-400 shadow-sm' : 'text-textMuted hover:text-textMain'
                  }`}
                >
                  Switch
                </button>
                <button
                  type="button"
                  onClick={() => { setError(null); setTab('create'); }}
                  className={`py-1.5 rounded-md text-xs font-bold flex items-center justify-center gap-1 transition-colors ${
                    tab === 'create' ? 'bg-surface text-red-600 dark:text-red-400 shadow-sm' : 'text-textMuted hover:text-textMain'
                  }`}
                >
                  <Plus size={12} /> New Room
                </button>
                <button
                  type="button"
                  onClick={() => { setError(null); setTab('join'); }}
                  className={`py-1.5 rounded-md text-xs font-bold flex items-center justify-center gap-1 transition-colors ${
                    tab === 'join' ? 'bg-surface text-red-600 dark:text-red-400 shadow-sm' : 'text-textMuted hover:text-textMain'
                  }`}
                >
                  <LogIn size={12} /> Join Code
                </button>
              </div>

              {tab === 'rooms' && (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectRoom(null);
                      setModalOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg border text-left transition-colors ${
                      !activeRoom
                        ? 'bg-red-500/10 border-red-500/40 text-textMain'
                        : 'bg-background border-borderBase text-textMain hover:border-red-500/30'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <HardDrive size={15} className="text-textMuted shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate">Local Versus</div>
                        <div className="text-[11px] text-textMuted">Saved on this device only</div>
                      </div>
                    </div>
                    {!activeRoom && <Check size={14} className="text-red-500 shrink-0" />}
                  </button>

                  {roomLinks.map((rl) => {
                    const isActive = activeRoom?.id === rl.roomId;
                    return (
                      <button
                        key={rl.roomId}
                        type="button"
                        onClick={() => {
                          onSelectRoom(rl.roomId);
                          setModalOpen(false);
                        }}
                        className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg border text-left transition-colors ${
                          isActive
                            ? 'bg-red-500/10 border-red-500/40 text-textMain'
                            : 'bg-background border-borderBase text-textMain hover:border-red-500/30'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Globe size={15} className={isActive ? 'text-red-500 shrink-0' : 'text-textMuted shrink-0'} />
                          <div className="min-w-0">
                            <div className="text-xs font-bold truncate">{rl.roomName}</div>
                            <div className="text-[11px] font-mono text-textMuted">Code: {rl.roomId}</div>
                          </div>
                        </div>
                        {isActive && <Check size={14} className="text-red-500 shrink-0" />}
                      </button>
                    );
                  })}

                  {roomLinks.length === 0 && (
                    <p className="text-xs text-textMuted text-center py-3">
                      No online rooms yet. Create a new room or join with a friend&apos;s code.
                    </p>
                  )}
                </div>
              )}

              {tab === 'create' && (
                <div className="space-y-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold uppercase text-textMuted">Room Name</label>
                    <input
                      type="text"
                      value={roomName}
                      onChange={(e) => setRoomName(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && submitCreate()}
                      placeholder="e.g. Weekend EPL Crew"
                      autoFocus
                      className="w-full bg-inputBg border border-borderBase rounded-lg px-3 py-2 text-sm text-textMain focus:outline-none focus:border-red-500"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold uppercase text-textMuted">
                      Starting Balance ({CURRENCY_SYMBOLS[currency]})
                    </label>
                    <input
                      type="number"
                      value={startBal}
                      onChange={(e) => setStartBal(e.target.value)}
                      className="w-full bg-inputBg border border-borderBase rounded-lg px-3 py-2 text-sm font-mono font-bold text-textMain focus:outline-none focus:border-red-500"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={submitCreate}
                    disabled={busy}
                    className="w-full py-2.5 rounded-lg bg-gradient-to-r from-red-600 to-orange-500 hover:from-red-500 hover:to-orange-400 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-all shadow-md shadow-red-600/20 disabled:opacity-50"
                  >
                    <Plus size={14} />
                    {busy ? 'Creating...' : 'Create Room'}
                  </button>
                </div>
              )}

              {tab === 'join' && (
                <div className="space-y-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold uppercase text-textMuted">Room Invite Code</label>
                    <input
                      type="text"
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                      onKeyDown={(e) => e.key === 'Enter' && submitJoin()}
                      placeholder="e.g. FIRE24"
                      maxLength={12}
                      autoFocus
                      className="w-full bg-inputBg border border-borderBase rounded-lg px-3 py-2 text-sm font-mono font-bold uppercase tracking-widest text-textMain focus:outline-none focus:border-red-500"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={submitJoin}
                    disabled={busy}
                    className="w-full py-2.5 rounded-lg bg-gradient-to-r from-red-600 to-orange-500 hover:from-red-500 hover:to-orange-400 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-all shadow-md shadow-red-600/20 disabled:opacity-50"
                  >
                    <LogIn size={14} />
                    {busy ? 'Joining...' : 'Join Room'}
                  </button>
                </div>
              )}

              {error && (
                <div className="text-xs text-danger font-medium">{error}</div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
