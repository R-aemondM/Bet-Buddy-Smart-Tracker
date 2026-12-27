import React, { useState, useEffect } from 'react';
import { Swords, Save, X, UserPlus, Scale, Coins, AlertCircle, Calendar, Link2, Plus, Trash2 } from 'lucide-react';
import { FixturePickerModal } from './FixturePickerModal';
import { PreloadedFixture } from '../services/scoresApiService';
import {
  BetType,
  CURRENCY_SYMBOLS,
  Currency,
  LegStatus,
  VersusBet,
  VersusBetStatus,
  VersusPlayer,
  calculateVersusPlayerBalance,
} from '../types';
import {
  MarketOptionsList,
  SelectionControl,
  getDefaultSelectionForMarket,
  getSuggestedOppositeSelection,
} from './MarketControls';

interface NewVersusBetFormProps {
  initialData?: VersusBet;
  players: VersusPlayer[];
  allBets: VersusBet[];
  currency: Currency;
  availableLeagues: string[];
  onSave: (bet: VersusBet) => void;
  onSaveMany?: (bets: VersusBet[]) => Promise<void> | void;
  onAddPlayer: (name: string) => VersusPlayer;
  onCancel: () => void;
}

const generateId = () => Date.now().toString(36) + Math.random().toString(36).substring(2, 9);

export const NewVersusBetForm: React.FC<NewVersusBetFormProps> = ({
  initialData,
  players,
  allBets,
  currency,
  availableLeagues,
  onSave,
  onSaveMany,
  onAddPlayer,
  onCancel,
}) => {
  const symbol = CURRENCY_SYMBOLS[currency];
  const isEditing = !!initialData;

  const [playerAId, setPlayerAId] = useState<string>(
    initialData?.sideA.playerId || players[0]?.id || ''
  );
  const [playerBId, setPlayerBId] = useState<string>(
    initialData?.sideB.playerId || players[1]?.id || players[0]?.id || ''
  );

  const [fixtureId, setFixtureId] = useState<string | undefined>(initialData?.fixtureId);
  const [matchName, setMatchName] = useState<string>(initialData?.matchName || '');
  const [league, setLeague] = useState<string>(initialData?.league || '');
  const [date, setDate] = useState<string>(
    initialData?.date || new Date().toISOString().split('T')[0]
  );
  const [showFixturePicker, setShowFixturePicker] = useState(false);

  const [sameMarket, setSameMarket] = useState<boolean>(
    initialData ? initialData.sideA.market === initialData.sideB.market : true
  );

  const [marketA, setMarketA] = useState<BetType>(
    initialData?.sideA.market || BetType.MATCH_WINNER
  );
  const [customMarketA, setCustomMarketA] = useState<string>(
    initialData?.sideA.customMarket || ''
  );
  const [selectionA, setSelectionA] = useState<string>(
    initialData?.sideA.selection || 'Home'
  );

  const [marketB, setMarketB] = useState<BetType>(
    initialData?.sideB.market || BetType.MATCH_WINNER
  );
  const [customMarketB, setCustomMarketB] = useState<string>(
    initialData?.sideB.customMarket || ''
  );
  const [selectionB, setSelectionB] = useState<string>(
    initialData?.sideB.selection || 'Away'
  );

  const [stakeMode, setStakeMode] = useState<'equal' | 'custom' | 'odds'>(() => {
    if (!initialData) return 'equal';
    if (initialData.sideA.stake === initialData.sideB.stake) return 'equal';
    if (typeof initialData.sideA.odds === 'number' && initialData.sideA.odds > 1) return 'odds';
    return 'custom';
  });
  const [stakeA, setStakeA] = useState<string>(
    initialData ? initialData.sideA.stake.toString() : '50'
  );
  const [stakeB, setStakeB] = useState<string>(
    initialData ? initialData.sideB.stake.toString() : '50'
  );
  const [oddsA, setOddsA] = useState<string>(
    initialData?.sideA.odds !== undefined ? initialData.sideA.odds.toString() : ''
  );
  const [oddsB, setOddsB] = useState<string>(
    initialData?.sideB.odds !== undefined ? initialData.sideB.odds.toString() : ''
  );

  const [addingFriendFor, setAddingFriendFor] = useState<'A' | 'B' | null>(null);
  const [newFriendName, setNewFriendName] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [queuedBets, setQueuedBets] = useState<VersusBet[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (stakeMode === 'equal') {
      setStakeB(stakeA);
    } else if (stakeMode === 'odds') {
      const a = parseFloat(stakeA) || 0;
      const o = parseFloat(oddsA) || 0;
      if (a > 0 && o > 1) {
        const computedB = Number((a * (o - 1)).toFixed(2));
        setStakeB(computedB.toString());
        const impliedB = Number((1 + a / computedB).toFixed(2));
        setOddsB(impliedB.toString());
      } else {
        setStakeB('0');
        setOddsB('');
      }
    }
  }, [stakeMode, stakeA, oddsA]);

  const handleNumericChange = (value: string, setter: (v: string) => void) => {
    if (value === '' || /^\d*\.?\d*$/.test(value)) {
      setter(value);
    }
  };

  const handleMarketAChange = (newMarket: BetType) => {
    setMarketA(newMarket);
    if (newMarket !== BetType.CUSTOM) {
      setCustomMarketA('');
    }
    const defaultA = getDefaultSelectionForMarket(newMarket);
    setSelectionA(defaultA);
    if (sameMarket) {
      setMarketB(newMarket);
      if (newMarket !== BetType.CUSTOM) {
        setCustomMarketB('');
      }
      setSelectionB(getSuggestedOppositeSelection(newMarket, defaultA));
    }
  };

  const handleSelectionAChange = (newSelection: string) => {
    setSelectionA(newSelection);
    if (sameMarket && !isEditing && marketA !== BetType.CUSTOM) {
      setSelectionB(getSuggestedOppositeSelection(marketA, newSelection));
    }
  };

  const handleMarketBChange = (newMarket: BetType) => {
    setMarketB(newMarket);
    if (newMarket !== BetType.CUSTOM) {
      setCustomMarketB('');
    }
    setSelectionB(getDefaultSelectionForMarket(newMarket));
  };

  const handleToggleSameMarket = (checked: boolean) => {
    setSameMarket(checked);
    if (checked) {
      setMarketB(marketA);
      setCustomMarketB(customMarketA);
      if (marketA !== BetType.CUSTOM) {
        setSelectionB(getSuggestedOppositeSelection(marketA, selectionA));
      }
    }
  };

  const handleCreateFriend = () => {
    const trimmed = newFriendName.trim();
    if (!trimmed) return;
    const created = onAddPlayer(trimmed);
    if (addingFriendFor === 'A') {
      setPlayerAId(created.id);
    } else if (addingFriendFor === 'B') {
      setPlayerBId(created.id);
    }
    setNewFriendName('');
    setAddingFriendFor(null);
  };

  const playerA = players.find((p) => p.id === playerAId);
  const playerB = players.find((p) => p.id === playerBId);

  const balanceA = playerA ? calculateVersusPlayerBalance(playerA, allBets).currentBalance : 0;
  const balanceB = playerB ? calculateVersusPlayerBalance(playerB, allBets).currentBalance : 0;

  const numStakeA = parseFloat(stakeA) || 0;
  const parsedOddsA = oddsA.trim() === '' ? undefined : parseFloat(oddsA);
  const parsedOddsB = oddsB.trim() === '' ? undefined : parseFloat(oddsB);
  const numStakeB =
    stakeMode === 'equal'
      ? numStakeA
      : stakeMode === 'odds'
        ? numStakeA > 0 && parsedOddsA !== undefined && parsedOddsA > 1
          ? Number((numStakeA * (parsedOddsA - 1)).toFixed(2))
          : 0
        : parseFloat(stakeB) || 0;
  const totalPot = numStakeA + numStakeB;

  const buildValidatedBet = (): VersusBet | null => {
    setFormError(null);
    if (!playerAId || !playerBId) {
      setFormError('Please select both players for the duel.');
      return null;
    }
    if (playerAId === playerBId) {
      setFormError('Please select two different players to bet against each other.');
      return null;
    }
    if (!matchName.trim()) {
      setFormError('Please enter the fixture or tournament name.');
      return null;
    }
    if (!selectionA.trim() || !selectionB.trim()) {
      setFormError('Please enter a selection for both players.');
      return null;
    }
    if (stakeMode === 'odds' && (parsedOddsA === undefined || isNaN(parsedOddsA) || parsedOddsA <= 1 || parsedOddsA > 1000000)) {
      setFormError('In Custom Odds mode, enter decimal odds greater than 1.00 (e.g. 2.50).');
      return null;
    }
    if (parsedOddsA !== undefined && (isNaN(parsedOddsA) || parsedOddsA < 1 || parsedOddsA > 1000000)) {
      setFormError('Custom odds must be between 1.00 and 1,000,000.');
      return null;
    }
    if (parsedOddsB !== undefined && (isNaN(parsedOddsB) || parsedOddsB < 1 || parsedOddsB > 1000000)) {
      setFormError('Custom odds must be between 1.00 and 1,000,000.');
      return null;
    }
    if (numStakeA <= 0 || numStakeB <= 0) {
      setFormError('Both bet portions must be greater than zero.');
      return null;
    }

    const effectiveMarketB = sameMarket ? marketA : marketB;
    const effectiveCustomA = marketA === BetType.CUSTOM ? customMarketA.trim().slice(0, 60) || undefined : undefined;
    const effectiveCustomB =
      effectiveMarketB === BetType.CUSTOM
        ? (sameMarket ? customMarketA : customMarketB).trim().slice(0, 60) || undefined
        : undefined;

    const finalOddsA =
      parsedOddsA !== undefined && parsedOddsA >= 1 ? Number(parsedOddsA.toFixed(2)) : undefined;
    const finalOddsB =
      stakeMode === 'odds' && numStakeB > 0
        ? Number((1 + numStakeA / numStakeB).toFixed(2))
        : parsedOddsB !== undefined && parsedOddsB >= 1
          ? Number(parsedOddsB.toFixed(2))
          : undefined;

    return {
      id: initialData ? initialData.id : generateId(),
      createdAt: initialData ? initialData.createdAt : Date.now(),
      fixtureId: fixtureId || undefined,
      matchName: matchName.trim(),
      league: league.trim() || undefined,
      date,
      sideA: {
        playerId: playerAId,
        market: marketA,
        customMarket: effectiveCustomA,
        selection: selectionA.trim(),
        stake: numStakeA,
        odds: finalOddsA,
        status: initialData?.sideA.status || LegStatus.PENDING,
        resultScore: initialData?.sideA.resultScore,
        notes: initialData?.sideA.notes,
      },
      sideB: {
        playerId: playerBId,
        market: effectiveMarketB,
        customMarket: effectiveCustomB,
        selection: selectionB.trim(),
        stake: numStakeB,
        odds: finalOddsB,
        status: initialData?.sideB.status || LegStatus.PENDING,
        resultScore: initialData?.sideB.resultScore,
        notes: initialData?.sideB.notes,
      },
      status: initialData ? initialData.status : VersusBetStatus.PENDING,
      groundingUrls: initialData?.groundingUrls,
      settledAt: initialData?.settledAt,
    };
  };

  const handleQueueAnother = () => {
    const bet = buildValidatedBet();
    if (!bet) return;
    setQueuedBets((prev) => [...prev, bet]);
    // Reset only the fixture details so players & stakes carry over cleanly
    setFixtureId(undefined);
    setMatchName('');
    setLeague('');
    setMarketA(BetType.MATCH_WINNER);
    setCustomMarketA('');
    setSelectionA('Home');
    setMarketB(BetType.MATCH_WINNER);
    setCustomMarketB('');
    setSelectionB('Away');
    setSameMarket(true);
    if (stakeMode !== 'odds') {
      setOddsA('');
      setOddsB('');
    }
    setFormError(null);
  };

  const handleSubmit = async () => {
    if (isEditing) {
      const bet = buildValidatedBet();
      if (!bet) return;
      onSave(bet);
      return;
    }

    // If user already queued duels and left the current fixture blank, save just the queued duels
    if (queuedBets.length > 0 && !matchName.trim()) {
      setSaving(true);
      try {
        if (onSaveMany) {
          await onSaveMany(queuedBets);
        } else {
          queuedBets.forEach((b) => onSave(b));
        }
      } finally {
        setSaving(false);
      }
      return;
    }

    const currentBet = buildValidatedBet();
    if (!currentBet) return;

    const allToSave = [...queuedBets, currentBet];
    setSaving(true);
    try {
      if (allToSave.length > 1 && onSaveMany) {
        await onSaveMany(allToSave);
      } else {
        await onSave(currentBet);
      }
    } finally {
      setSaving(false);
    }
  };

  const totalSubmitCount = isEditing
    ? 1
    : queuedBets.length + (matchName.trim() || queuedBets.length === 0 ? 1 : 0);

  return (
    <div className="bg-surface rounded-xl border border-red-500/30 shadow-xl overflow-hidden transition-colors">
      <div className="p-6 border-b border-borderBase flex justify-between items-center bg-inputBg">
        <h2 className="text-xl font-bold text-textMain flex items-center gap-2">
          <Swords className="text-red-500" size={22} />
          {isEditing ? 'Edit Versus Bet' : 'Create Versus Bet'}
        </h2>
        <button
          type="button"
          onClick={onCancel}
          className="text-textMuted hover:text-textMain p-1.5 rounded-lg hover:bg-surface transition-colors"
          aria-label="Close"
        >
          <X size={20} />
        </button>
      </div>

      <div className="p-6 space-y-6">
        {formError && (
          <div className="p-3 rounded-lg border border-danger/30 bg-danger/10 text-danger text-sm flex items-center gap-2">
            <AlertCircle size={16} className="shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        {/* Matchup / Friends */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-textMuted uppercase tracking-wider">
              Head-to-Head Players
            </label>
            {addingFriendFor && (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newFriendName}
                  onChange={(e) => setNewFriendName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleCreateFriend()}
                  placeholder="Friend's name..."
                  autoFocus
                  className="bg-inputBg border border-red-500 rounded-lg px-2.5 py-1 text-xs text-textMain focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleCreateFriend}
                  className="px-2.5 py-1 bg-red-600 text-white rounded-lg text-xs font-bold hover:bg-red-500 transition-colors"
                >
                  Add
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAddingFriendFor(null);
                    setNewFriendName('');
                  }}
                  className="p-1 text-textMuted hover:text-textMain"
                >
                  <X size={14} />
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-11 gap-3 items-center">
            <div className="md:col-span-5 bg-background p-3.5 rounded-lg border border-red-500/25 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-red-600 dark:text-red-400 uppercase tracking-wider">Challenger (Side A)</span>
                <button
                  type="button"
                  onClick={() => setAddingFriendFor('A')}
                  className="text-xs text-textMuted hover:text-red-500 flex items-center gap-1 font-medium"
                >
                  <UserPlus size={12} /> New Friend
                </button>
              </div>
              <select
                value={playerAId}
                onChange={(e) => setPlayerAId(e.target.value)}
                className="w-full bg-inputBg border border-borderBase rounded-lg px-3 py-2 text-textMain text-sm font-semibold focus:outline-none focus:border-red-500"
              >
                {players.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({symbol}{calculateVersusPlayerBalance(p, allBets).currentBalance.toFixed(2)})
                  </option>
                ))}
              </select>
              {playerA && (
                <div className="text-xs text-textMuted flex justify-between">
                  <span>Available Balance</span>
                  <span className="font-mono font-semibold text-textMain">
                    {symbol}{balanceA.toFixed(2)}
                  </span>
                </div>
              )}
            </div>

            <div className="md:col-span-1 flex justify-center py-1">
              <div className="w-9 h-9 rounded-full bg-red-500/10 border border-red-500/30 flex items-center justify-center text-xs font-bold text-red-500">
                VS
              </div>
            </div>

            <div className="md:col-span-5 bg-background p-3.5 rounded-lg border border-orange-500/25 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-orange-600 dark:text-orange-400 uppercase tracking-wider">Opponent (Side B)</span>
                <button
                  type="button"
                  onClick={() => setAddingFriendFor('B')}
                  className="text-xs text-textMuted hover:text-orange-500 flex items-center gap-1 font-medium"
                >
                  <UserPlus size={12} /> New Friend
                </button>
              </div>
              <select
                value={playerBId}
                onChange={(e) => setPlayerBId(e.target.value)}
                className="w-full bg-inputBg border border-borderBase rounded-lg px-3 py-2 text-textMain text-sm font-semibold focus:outline-none focus:border-orange-500"
              >
                {players.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({symbol}{calculateVersusPlayerBalance(p, allBets).currentBalance.toFixed(2)})
                  </option>
                ))}
              </select>
              {playerB && (
                <div className="text-xs text-textMuted flex justify-between">
                  <span>Available Balance</span>
                  <span className="font-mono font-semibold text-textMain">
                    {symbol}{balanceB.toFixed(2)}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Fixture Details */}
        <div className="p-4 bg-background rounded-lg border border-borderBase space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className="md:col-span-5 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs text-textMuted font-bold uppercase flex items-center gap-1.5">
                  {marketA === BetType.OUTRIGHT ? 'Tournament / Competition' : 'Fixture / Match Name'}
                  {fixtureId && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-mono text-success normal-case" title={`Linked official ID: ${fixtureId}`}>
                      <Link2 size={10} /> {fixtureId}
                    </span>
                  )}
                </label>
                {marketA !== BetType.OUTRIGHT && (
                  <button
                    type="button"
                    onClick={() => setShowFixturePicker(true)}
                    className="text-[11px] font-bold text-red-500 hover:underline flex items-center gap-1"
                  >
                    <Calendar size={11} /> Pick Fixture
                  </button>
                )}
              </div>
              <input
                type="text"
                value={matchName}
                onChange={(e) => {
                  setMatchName(e.target.value);
                  if (fixtureId) setFixtureId(undefined);
                }}
                placeholder={marketA === BetType.OUTRIGHT ? 'e.g. Premier League 2026/27' : 'e.g. Man City vs Arsenal'}
                className="w-full bg-inputBg border border-borderBase rounded-lg px-3 py-2 text-textMain text-sm focus:outline-none focus:border-red-500"
              />
            </div>
            <div className="md:col-span-4 space-y-1">
              <label className="text-xs text-textMuted font-bold uppercase">League / Competition</label>
              <input
                type="text"
                list="versus-leagues-list"
                value={league}
                onChange={(e) => setLeague(e.target.value)}
                placeholder="e.g. EPL, UCL, NBA..."
                className="w-full bg-inputBg border border-borderBase rounded-lg px-3 py-2 text-textMain text-sm focus:outline-none focus:border-red-500"
              />
              <datalist id="versus-leagues-list">
                {availableLeagues.map((l) => (
                  <option key={l} value={l} />
                ))}
              </datalist>
            </div>
            <div className="md:col-span-3 space-y-1">
              <label className="text-xs text-textMuted font-bold uppercase">Match Date</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full bg-inputBg border border-borderBase rounded-lg px-3 py-2 text-textMain text-sm focus:outline-none focus:border-red-500"
              />
            </div>
          </div>

          {/* Market Mode Switch */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-borderBase/60">
            <span className="text-xs font-medium text-textMuted">
              Choose whether both friends bet on the same market or pick independent markets on this fixture.
            </span>
            <div className="flex bg-inputBg p-1 rounded-lg border border-borderBase">
              <button
                type="button"
                onClick={() => handleToggleSameMarket(true)}
                className={`px-3 py-1 rounded text-xs font-semibold transition-colors ${
                  sameMarket ? 'bg-surface text-red-600 dark:text-red-400 shadow-sm' : 'text-textMuted hover:text-textMain'
                }`}
              >
                Same Market
              </button>
              <button
                type="button"
                onClick={() => handleToggleSameMarket(false)}
                className={`px-3 py-1 rounded text-xs font-semibold transition-colors ${
                  !sameMarket ? 'bg-surface text-red-600 dark:text-red-400 shadow-sm' : 'text-textMuted hover:text-textMain'
                }`}
              >
                Split Markets
              </button>
            </div>
          </div>

          {sameMarket && (
            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs text-textMuted font-bold uppercase">Shared Market</label>
                <select
                  value={marketA}
                  onChange={(e) => handleMarketAChange(e.target.value as BetType)}
                  className="w-full bg-inputBg border border-borderBase rounded-lg px-3 py-2 text-textMain text-sm focus:outline-none focus:border-red-500"
                >
                  <MarketOptionsList />
                </select>
              </div>
              {marketA === BetType.CUSTOM && (
                <div className="space-y-1">
                  <label className="text-xs text-red-600 dark:text-red-400 font-bold uppercase">
                    Custom Bet / Market Name
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={customMarketA}
                    onChange={(e) => setCustomMarketA(e.target.value)}
                    placeholder="e.g. First Yellow Card, Total Corners, Who Scores First..."
                    className="w-full bg-inputBg border border-red-500/40 rounded-lg px-3 py-2 text-textMain text-sm focus:outline-none focus:border-red-500"
                  />
                  <p className="text-[11px] text-textMuted">
                    Custom bets stay Pending for manual gavel settlement.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Side A & Side B Picks */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
            <div className="p-3.5 rounded-lg bg-surface border border-red-500/20 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-red-600 dark:text-red-400 uppercase tracking-wider truncate">
                  {playerA?.name || 'Player A'}&apos;s Pick
                </span>
              </div>
              {!sameMarket && (
                <div className="space-y-2">
                  <div className="space-y-1">
                    <label className="text-xs text-textMuted font-bold uppercase">Market</label>
                    <select
                      value={marketA}
                      onChange={(e) => handleMarketAChange(e.target.value as BetType)}
                      className="w-full bg-inputBg border border-borderBase rounded-lg px-3 py-2 text-textMain text-sm focus:outline-none focus:border-red-500"
                    >
                      <MarketOptionsList />
                    </select>
                  </div>
                  {marketA === BetType.CUSTOM && (
                    <div className="space-y-1">
                      <label className="text-xs text-red-600 dark:text-red-400 font-bold uppercase">
                        Custom Bet Name
                      </label>
                      <input
                        type="text"
                        maxLength={60}
                        value={customMarketA}
                        onChange={(e) => setCustomMarketA(e.target.value)}
                        placeholder="e.g. First Yellow Card, Total Corners..."
                        className="w-full bg-inputBg border border-red-500/40 rounded-lg px-3 py-2 text-textMain text-sm focus:outline-none focus:border-red-500"
                      />
                    </div>
                  )}
                </div>
              )}
              <div className="space-y-1">
                <label className="text-xs text-textMuted font-bold uppercase">Selection</label>
                <SelectionControl
                  id="side-a"
                  market={marketA}
                  selection={selectionA}
                  matchName={matchName}
                  onChange={handleSelectionAChange}
                />
              </div>
            </div>

            <div className="p-3.5 rounded-lg bg-surface border border-orange-500/20 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-orange-600 dark:text-orange-400 uppercase tracking-wider truncate">
                  {playerB?.name || 'Player B'}&apos;s Pick
                </span>
              </div>
              {!sameMarket && (
                <div className="space-y-2">
                  <div className="space-y-1">
                    <label className="text-xs text-textMuted font-bold uppercase">Market</label>
                    <select
                      value={marketB}
                      onChange={(e) => handleMarketBChange(e.target.value as BetType)}
                      className="w-full bg-inputBg border border-borderBase rounded-lg px-3 py-2 text-textMain text-sm focus:outline-none focus:border-orange-500"
                    >
                      <MarketOptionsList />
                    </select>
                  </div>
                  {marketB === BetType.CUSTOM && (
                    <div className="space-y-1">
                      <label className="text-xs text-orange-600 dark:text-orange-400 font-bold uppercase">
                        Custom Bet Name
                      </label>
                      <input
                        type="text"
                        maxLength={60}
                        value={customMarketB}
                        onChange={(e) => setCustomMarketB(e.target.value)}
                        placeholder="e.g. Player to Score, Red Card..."
                        className="w-full bg-inputBg border border-orange-500/40 rounded-lg px-3 py-2 text-textMain text-sm focus:outline-none focus:border-orange-500"
                      />
                    </div>
                  )}
                </div>
              )}
              <div className="space-y-1">
                <label className="text-xs text-textMuted font-bold uppercase">Selection</label>
                <SelectionControl
                  id="side-b"
                  market={sameMarket ? marketA : marketB}
                  selection={selectionB}
                  matchName={matchName}
                  onChange={setSelectionB}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Bet Portions / Stakes */}
        <div className="space-y-4 pt-2 border-t border-borderBase">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-bold text-textMuted uppercase tracking-wider flex items-center gap-2">
              <Scale size={14} className="text-red-500" /> Bet Portions (Pot Stakes)
            </label>
            <div className="flex flex-wrap bg-inputBg p-1 rounded-lg border border-borderBase gap-0.5">
              <button
                type="button"
                onClick={() => setStakeMode('equal')}
                className={`px-3 py-1 rounded text-xs font-semibold transition-colors ${
                  stakeMode === 'equal' ? 'bg-surface text-red-600 dark:text-red-400 shadow-sm' : 'text-textMuted hover:text-textMain'
                }`}
              >
                Equal (1:1)
              </button>
              <button
                type="button"
                onClick={() => setStakeMode('odds')}
                className={`px-3 py-1 rounded text-xs font-semibold transition-colors ${
                  stakeMode === 'odds' ? 'bg-surface text-red-600 dark:text-red-400 shadow-sm' : 'text-textMuted hover:text-textMain'
                }`}
              >
                Custom Odds
              </button>
              <button
                type="button"
                onClick={() => setStakeMode('custom')}
                className={`px-3 py-1 rounded text-xs font-semibold transition-colors ${
                  stakeMode === 'custom' ? 'bg-surface text-red-600 dark:text-red-400 shadow-sm' : 'text-textMuted hover:text-textMain'
                }`}
              >
                Custom Portions
              </button>
            </div>
          </div>

          {stakeMode === 'equal' ? (
            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-bold text-textMuted uppercase">
                  Each Player Bets ({symbol})
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={stakeA}
                  onChange={(e) => handleNumericChange(e.target.value, setStakeA)}
                  className="w-full bg-inputBg border border-borderBase rounded-lg px-4 py-3 text-textMain font-bold focus:outline-none focus:border-red-500"
                />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-textMuted uppercase">
                    {playerA?.name || 'Side A'} Custom Odds (Optional)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={oddsA}
                    onChange={(e) => handleNumericChange(e.target.value, setOddsA)}
                    placeholder="e.g. 2.00"
                    className="w-full bg-inputBg border border-borderBase rounded-lg px-3 py-2 text-textMain text-sm font-mono focus:outline-none focus:border-red-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-textMuted uppercase">
                    {playerB?.name || 'Side B'} Custom Odds (Optional)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={oddsB}
                    onChange={(e) => handleNumericChange(e.target.value, setOddsB)}
                    placeholder="e.g. 2.00"
                    className="w-full bg-inputBg border border-borderBase rounded-lg px-3 py-2 text-textMain text-sm font-mono focus:outline-none focus:border-orange-500"
                  />
                </div>
              </div>
            </div>
          ) : stakeMode === 'odds' ? (
            <div className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-red-600 dark:text-red-400 uppercase">
                    {playerA?.name || 'Player A'} Stake ({symbol})
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={stakeA}
                    onChange={(e) => handleNumericChange(e.target.value, setStakeA)}
                    className="w-full bg-inputBg border border-borderBase rounded-lg px-4 py-3 text-textMain font-bold focus:outline-none focus:border-red-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-red-600 dark:text-red-400 uppercase">
                    {playerA?.name || 'Player A'} Custom Odds (Decimal)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={oddsA}
                    onChange={(e) => handleNumericChange(e.target.value, setOddsA)}
                    placeholder="e.g. 2.50"
                    className="w-full bg-inputBg border border-borderBase rounded-lg px-4 py-3 text-textMain font-mono font-bold focus:outline-none focus:border-red-500"
                  />
                </div>
              </div>
              <p className="text-xs text-textMuted">
                {playerB?.name || 'Player B'} automatically covers{' '}
                <span className="font-mono font-bold text-orange-600 dark:text-orange-400">
                  {symbol}{numStakeB.toFixed(2)}
                </span>{' '}
                to match those odds
                {numStakeB > 0 && (
                  <>
                    {' '}
                    (implied odds{' '}
                    <span className="font-mono font-bold text-textMain">
                      @{(1 + numStakeA / numStakeB).toFixed(2)}
                    </span>
                    ).
                  </>
                )}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-red-600 dark:text-red-400 uppercase">
                    {playerA?.name || 'Player A'} Portion ({symbol})
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={stakeA}
                    onChange={(e) => handleNumericChange(e.target.value, setStakeA)}
                    className="w-full bg-inputBg border border-borderBase rounded-lg px-4 py-3 text-textMain font-bold focus:outline-none focus:border-red-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-textMuted uppercase">
                    {playerA?.name || 'Side A'} Custom Odds (Optional)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={oddsA}
                    onChange={(e) => handleNumericChange(e.target.value, setOddsA)}
                    placeholder={numStakeA > 0 && numStakeB > 0 ? `Implied ${(1 + numStakeB / numStakeA).toFixed(2)}` : 'e.g. 2.50'}
                    className="w-full bg-inputBg border border-borderBase rounded-lg px-3 py-2 text-textMain text-sm font-mono focus:outline-none focus:border-red-500"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-orange-600 dark:text-orange-400 uppercase">
                    {playerB?.name || 'Player B'} Portion ({symbol})
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={stakeB}
                    onChange={(e) => handleNumericChange(e.target.value, setStakeB)}
                    className="w-full bg-inputBg border border-borderBase rounded-lg px-4 py-3 text-textMain font-bold focus:outline-none focus:border-orange-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-textMuted uppercase">
                    {playerB?.name || 'Side B'} Custom Odds (Optional)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={oddsB}
                    onChange={(e) => handleNumericChange(e.target.value, setOddsB)}
                    placeholder={numStakeA > 0 && numStakeB > 0 ? `Implied ${(1 + numStakeA / numStakeB).toFixed(2)}` : 'e.g. 1.67'}
                    className="w-full bg-inputBg border border-borderBase rounded-lg px-3 py-2 text-textMain text-sm font-mono focus:outline-none focus:border-orange-500"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Pot & Payout Preview */}
          <div className="bg-red-500/10 rounded-lg p-4 border border-red-500/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-xs font-bold text-red-600 dark:text-red-400 uppercase tracking-wider flex items-center gap-1.5">
                <Coins size={14} /> Total Duel Pot
              </div>
              <div className="text-xs text-textMuted">
                {playerA?.name || 'Side A'} wins +{symbol}{numStakeB.toFixed(2)}
                {parsedOddsA !== undefined && parsedOddsA >= 1 ? ` (@${parsedOddsA.toFixed(2)})` : ''}
                {' · '}
                {playerB?.name || 'Side B'} wins +{symbol}{numStakeA.toFixed(2)}
                {stakeMode === 'odds' && numStakeB > 0
                  ? ` (@${(1 + numStakeA / numStakeB).toFixed(2)})`
                  : parsedOddsB !== undefined && parsedOddsB >= 1
                    ? ` (@${parsedOddsB.toFixed(2)})`
                    : ''}
              </div>
            </div>
            <div className="text-2xl font-bold text-red-600 dark:text-red-400 font-mono tabular-nums">
              {symbol}{totalPot.toFixed(2)}
            </div>
          </div>
        </div>

        {/* Queued Duels Preview */}
        {!isEditing && queuedBets.length > 0 && (
          <div className="p-4 rounded-xl bg-background border border-orange-500/30 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-orange-500">
                Queued Bets in This Room ({queuedBets.length})
              </span>
              <span className="text-xs font-mono text-textMuted">
                Total Queued Pots: {symbol}
                {queuedBets.reduce((sum, b) => sum + b.sideA.stake + b.sideB.stake, 0).toFixed(2)}
              </span>
            </div>
            <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
              {queuedBets.map((qb, idx) => {
                const pA = players.find((p) => p.id === qb.sideA.playerId)?.name || 'Side A';
                const pB = players.find((p) => p.id === qb.sideB.playerId)?.name || 'Side B';
                return (
                  <div
                    key={qb.id}
                    className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-surface border border-borderBase text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-textMain truncate">
                        {idx + 1}. {qb.matchName}
                        <span className="text-textMuted font-mono font-normal ml-2">{qb.date}</span>
                      </div>
                      <div className="text-[11px] text-textMuted truncate">
                        {pA}: {qb.sideA.customMarket ? `${qb.sideA.customMarket} — ` : ''}{qb.sideA.selection} ({symbol}{qb.sideA.stake}{qb.sideA.odds ? ` @${qb.sideA.odds.toFixed(2)}` : ''}) vs {pB}: {qb.sideB.customMarket ? `${qb.sideB.customMarket} — ` : ''}{qb.sideB.selection} ({symbol}{qb.sideB.stake}{qb.sideB.odds ? ` @${qb.sideB.odds.toFixed(2)}` : ''})
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setQueuedBets((prev) => prev.filter((item) => item.id !== qb.id))}
                      className="p-1.5 rounded text-textMuted hover:text-danger transition-colors shrink-0"
                      title="Remove queued duel"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            className="px-6 py-2.5 rounded-lg border border-borderBase text-textMuted hover:bg-inputBg font-medium transition-colors disabled:opacity-50"
          >
            Cancel
          </button>
          {!isEditing && (
            <button
              type="button"
              onClick={handleQueueAnother}
              disabled={saving}
              className="px-5 py-2.5 rounded-lg border border-red-500/40 bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 font-bold flex items-center gap-1.5 transition-all disabled:opacity-50"
            >
              <Plus size={16} />
              Add Another Bet
            </button>
          )}
          <button
            type="button"
            onClick={handleSubmit}
            disabled={saving}
            className="px-8 py-2.5 rounded-lg bg-gradient-to-r from-red-600 to-orange-500 hover:from-red-500 hover:to-orange-400 text-white font-bold flex items-center gap-2 transition-all shadow-lg shadow-red-600/25 disabled:opacity-50"
          >
            <Save size={18} />
            {saving
              ? 'Saving...'
              : isEditing
                ? 'Update Duel'
                : totalSubmitCount > 1
                  ? `Lock In All (${totalSubmitCount}) Bets`
                  : 'Lock In Versus Bet'}
          </button>
        </div>
      </div>

      <FixturePickerModal
        isOpen={showFixturePicker}
        accent="red"
        onSelect={(fx: PreloadedFixture) => {
          setFixtureId(fx.id);
          setMatchName(fx.matchName);
          if (fx.league) setLeague(fx.league);
          setDate(fx.date);
          setShowFixturePicker(false);
        }}
        onClose={() => setShowFixturePicker(false)}
      />
    </div>
  );
};
