import React, { useMemo, useState } from 'react';
import {
  Swords,
  Trophy,
  Coins,
  Clock,
  History,
  PlusCircle,
  UserPlus,
  Edit2,
  Check,
  X,
  Users,
} from 'lucide-react';
import {
  CURRENCY_SYMBOLS,
  Currency,
  VersusBet,
  VersusBetStatus,
  VersusPlayer,
  calculateVersusPlayerBalance,
} from '../types';
import { StatsCard } from './StatsCard';
import { VersusBetList } from './VersusBetList';
import { buildPlayerSummaries } from './VersusStatsPanel';

interface VersusDashboardProps {
  bets: VersusBet[];
  players: VersusPlayer[];
  currency: Currency;
  onUpdateBet: (bet: VersusBet) => void;
  onEditBet: (bet: VersusBet) => void;
  onDeleteBet: (betId: string) => void;
  onNewDuel: () => void;
  onViewAllDuels?: () => void;
  onRenamePlayer: (playerId: string, name: string) => void;
  onSetPlayerBalance: (playerId: string, newBalance: number) => void;
  onAddPlayer: (name: string) => void;
}

export const VersusDashboard: React.FC<VersusDashboardProps> = ({
  bets,
  players,
  currency,
  onUpdateBet,
  onEditBet,
  onDeleteBet,
  onNewDuel,
  onViewAllDuels,
  onRenamePlayer,
  onSetPlayerBalance,
  onAddPlayer,
}) => {
  const symbol = CURRENCY_SYMBOLS[currency];

  const [focusAId, setFocusAId] = useState<string>(players[0]?.id || '');
  const [focusBId, setFocusBId] = useState<string>(players[1]?.id || players[0]?.id || '');

  const [editingPlayerId, setEditingPlayerId] = useState<string | null>(null);
  const [editNameVal, setEditNameVal] = useState('');
  const [editBalVal, setEditBalVal] = useState('');

  const [showAddFriend, setShowAddFriend] = useState(false);
  const [newFriendName, setNewFriendName] = useState('');

  // Ensure focused IDs stay valid if players array changes
  const effectiveA = players.find((p) => p.id === focusAId) || players[0];
  const effectiveB =
    players.find((p) => p.id === focusBId && p.id !== effectiveA?.id) ||
    players.find((p) => p.id !== effectiveA?.id) ||
    players[0];

  const summaries = useMemo(() => buildPlayerSummaries(players, bets), [players, bets]);

  const headToHead = useMemo(() => {
    if (!effectiveA || !effectiveB || effectiveA.id === effectiveB.id) {
      return { winsA: 0, winsB: 0, pushes: 0, netA: 0, totalDuels: 0 };
    }
    let winsA = 0;
    let winsB = 0;
    let pushes = 0;
    let netA = 0;

    bets.forEach((b) => {
      const matchAB = b.sideA.playerId === effectiveA.id && b.sideB.playerId === effectiveB.id;
      const matchBA = b.sideA.playerId === effectiveB.id && b.sideB.playerId === effectiveA.id;
      if (!matchAB && !matchBA) return;
      if (b.status === VersusBetStatus.PENDING) return;

      if (matchAB) {
        if (b.status === VersusBetStatus.PLAYER_A_WON) {
          winsA += 1;
          netA += b.sideB.stake;
        } else if (b.status === VersusBetStatus.PLAYER_B_WON) {
          winsB += 1;
          netA -= b.sideA.stake;
        } else {
          pushes += 1;
        }
      } else if (matchBA) {
        if (b.status === VersusBetStatus.PLAYER_B_WON) {
          winsA += 1;
          netA += b.sideA.stake;
        } else if (b.status === VersusBetStatus.PLAYER_A_WON) {
          winsB += 1;
          netA -= b.sideB.stake;
        } else {
          pushes += 1;
        }
      }
    });

    return { winsA, winsB, pushes, netA, totalDuels: winsA + winsB + pushes };
  }, [bets, effectiveA, effectiveB]);

  const dashboardMetrics = useMemo(() => {
    const pendingBets = bets.filter((b) => b.status === VersusBetStatus.PENDING);
    const settledBets = bets.filter((b) => b.status !== VersusBetStatus.PENDING);

    const activePots = pendingBets.reduce((acc, b) => acc + b.sideA.stake + b.sideB.stake, 0);
    const settledPots = settledBets.reduce((acc, b) => acc + b.sideA.stake + b.sideB.stake, 0);
    const biggestPot = settledBets.reduce(
      (max, b) => Math.max(max, b.sideA.stake + b.sideB.stake),
      0
    );

    return {
      activeCount: pendingBets.length,
      settledCount: settledBets.length,
      activePots,
      settledPots,
      biggestPot,
    };
  }, [bets]);

  const startEditPlayer = (player: VersusPlayer) => {
    const { currentBalance } = calculateVersusPlayerBalance(player, bets);
    setEditingPlayerId(player.id);
    setEditNameVal(player.name);
    setEditBalVal(currentBalance.toFixed(2));
  };

  const saveEditPlayer = (playerId: string) => {
    if (editNameVal.trim()) {
      onRenamePlayer(playerId, editNameVal.trim());
    }
    const parsedBal = parseFloat(editBalVal);
    if (!isNaN(parsedBal)) {
      onSetPlayerBalance(playerId, parsedBal);
    }
    setEditingPlayerId(null);
  };

  const handleCreateFriend = () => {
    if (!newFriendName.trim()) return;
    onAddPlayer(newFriendName.trim());
    setNewFriendName('');
    setShowAddFriend(false);
  };

  const summaryA = summaries.find((s) => s.player.id === effectiveA?.id);
  const summaryB = summaries.find((s) => s.player.id === effectiveB?.id);

  return (
    <div className="space-y-5 sm:space-y-7 animate-fade-in">
      {/* Head-to-Head Scoreboard */}
      {players.length < 2 && (
        <div className="bg-surface rounded-xl border border-borderBase px-5 py-6 text-center space-y-1.5">
          <h2 className="text-sm font-semibold text-textMain">Head-to-Head</h2>
          <p className="text-xs text-textMuted">
            Add at least two players below to track duels and head-to-head scores.
          </p>
        </div>
      )}
      {effectiveA && effectiveB && effectiveA.id !== effectiveB.id && (() => {
        const pctA = headToHead.totalDuels > 0 ? (headToHead.winsA / headToHead.totalDuels) * 100 : 0;
        const pctP = headToHead.totalDuels > 0 ? (headToHead.pushes / headToHead.totalDuels) * 100 : 0;
        const pctB = headToHead.totalDuels > 0 ? (headToHead.winsB / headToHead.totalDuels) * 100 : 0;
        const aLeading = headToHead.winsA > headToHead.winsB;
        const bLeading = headToHead.winsB > headToHead.winsA;
        const netA = summaryA?.netProfit || 0;
        const netB = summaryB?.netProfit || 0;

        return (
          <div className="bg-surface rounded-xl border border-borderBase overflow-hidden">
            {/* Panel Header */}
            <div className="px-4 py-2.5 sm:px-6 sm:py-3 border-b border-borderBase flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="text-sm sm:text-base font-semibold text-textMain whitespace-nowrap">Head-to-Head</h2>
                <span className="text-xs text-textMuted font-mono tabular-nums truncate">
                  · {headToHead.totalDuels} {headToHead.totalDuels === 1 ? 'duel' : 'duels'}
                </span>
              </div>
              <div className="flex items-center gap-2.5 shrink-0">
                {players.length > 2 && (
                  <div className="flex items-center gap-1.5 text-xs">
                    <select
                      value={effectiveA.id}
                      onChange={(e) => setFocusAId(e.target.value)}
                      className="bg-inputBg border border-borderBase rounded-md px-2 py-1 text-textMain font-medium focus:outline-none focus:border-red-500 max-w-[100px] sm:max-w-[130px] truncate"
                    >
                      {players.map((p) => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                    </select>
                    <span className="text-textMuted">vs</span>
                    <select
                      value={effectiveB.id}
                      onChange={(e) => setFocusBId(e.target.value)}
                      className="bg-inputBg border border-borderBase rounded-md px-2 py-1 text-textMain font-medium focus:outline-none focus:border-red-500 max-w-[100px] sm:max-w-[130px] truncate"
                    >
                      {players.map((p) => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                    </select>
                  </div>
                )}
                <button
                  type="button"
                  onClick={onNewDuel}
                  className="hidden md:flex px-3.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <PlusCircle size={14} /> New Duel
                </button>
              </div>
            </div>

            {/* Symmetrical Matchup Band */}
            <div className="px-4 py-5 sm:px-8 sm:py-6 grid grid-cols-[1fr_auto_1fr] items-center gap-3 sm:gap-8">
              {/* Player A */}
              <div className="min-w-0 text-left">
                <div className="text-xs font-medium text-red-600 dark:text-red-400 mb-0.5">Side A</div>
                <div className="text-base sm:text-xl font-semibold text-textMain truncate leading-tight">
                  {effectiveA.name}
                </div>
                <div className="text-[11px] sm:text-xs text-textMuted font-mono tabular-nums mt-1">
                  {headToHead.winsA}W
                </div>
              </div>

              {/* Center Score */}
              <div className="flex flex-col items-center justify-center text-center shrink-0 px-1 sm:px-4">
                <div className="font-display text-4xl sm:text-6xl font-bold tabular-nums leading-none tracking-tight flex items-center gap-2 sm:gap-3">
                  <span className={aLeading ? 'text-red-600 dark:text-red-400' : 'text-textMain'}>
                    {headToHead.winsA}
                  </span>
                  <span className="text-textMuted/50 font-normal text-2xl sm:text-4xl">–</span>
                  <span className={bLeading ? 'text-orange-600 dark:text-orange-400' : 'text-textMain'}>
                    {headToHead.winsB}
                  </span>
                </div>
                <div className="text-[11px] text-textMuted font-mono tabular-nums mt-1.5 whitespace-nowrap">
                  {headToHead.pushes > 0
                    ? `${headToHead.pushes} ${headToHead.pushes === 1 ? 'draw' : 'draws'}`
                    : headToHead.totalDuels === 0
                      ? 'No results yet'
                      : headToHead.winsA === headToHead.winsB
                        ? 'All square'
                        : `${headToHead.netA >= 0 ? effectiveA.name : effectiveB.name} +${symbol}${Math.abs(headToHead.netA).toFixed(0)}`}
                </div>
              </div>

              {/* Player B */}
              <div className="min-w-0 text-right">
                <div className="text-xs font-medium text-orange-600 dark:text-orange-400 mb-0.5">Side B</div>
                <div className="text-base sm:text-xl font-semibold text-textMain truncate leading-tight">
                  {effectiveB.name}
                </div>
                <div className="text-[11px] sm:text-xs text-textMuted font-mono tabular-nums mt-1">
                  {headToHead.winsB}W
                </div>
              </div>
            </div>

            {/* Thin Split Rivalry Bar */}
            <div className="h-[3px] w-full bg-borderBase flex overflow-hidden">
              {headToHead.totalDuels > 0 && (
                <>
                  <div className="h-full bg-red-600 transition-all duration-300" style={{ width: `${pctA}%` }} />
                  <div className="h-full bg-textMuted/35 transition-all duration-300" style={{ width: `${pctP}%` }} />
                  <div className="h-full bg-orange-500 transition-all duration-300" style={{ width: `${pctB}%` }} />
                </>
              )}
            </div>

            {/* Mirrored Balance Strip */}
            <div className="grid grid-cols-2 divide-x divide-borderBase bg-inputBg/40">
              <div className="px-4 py-3 sm:px-8 sm:py-3.5 min-w-0 text-left">
                <div className="text-[11px] text-textMuted font-medium mb-0.5">Balance</div>
                <div className="flex items-baseline justify-between gap-2 flex-wrap">
                  <span className="font-display text-2xl sm:text-3xl font-bold text-textMain tabular-nums leading-none">
                    {symbol}{(summaryA?.currentBalance || 0).toFixed(2)}
                  </span>
                  <span className={`text-[11px] sm:text-xs font-mono font-semibold tabular-nums ${netA >= 0 ? 'text-success' : 'text-danger'}`}>
                    {netA >= 0 ? '+' : ''}{symbol}{netA.toFixed(2)}
                  </span>
                </div>
              </div>

              <div className="px-4 py-3 sm:px-8 sm:py-3.5 min-w-0 text-right">
                <div className="text-[11px] text-textMuted font-medium mb-0.5">Balance</div>
                <div className="flex items-baseline justify-between gap-2 flex-wrap flex-row-reverse">
                  <span className="font-display text-2xl sm:text-3xl font-bold text-textMain tabular-nums leading-none">
                    {symbol}{(summaryB?.currentBalance || 0).toFixed(2)}
                  </span>
                  <span className={`text-[11px] sm:text-xs font-mono font-semibold tabular-nums ${netB >= 0 ? 'text-success' : 'text-danger'}`}>
                    {netB >= 0 ? '+' : ''}{symbol}{netB.toFixed(2)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Summary Stat Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatsCard
          title="Active Pots"
          value={dashboardMetrics.activePots.toFixed(2)}
          isMoney
          currency={currency}
          icon={Clock}
          color="text-orange-500"
        />
        <StatsCard
          title="Active Duels"
          value={dashboardMetrics.activeCount}
          icon={Swords}
          color="text-red-500"
        />
        <StatsCard
          title="Total Pot Traded"
          value={dashboardMetrics.settledPots.toFixed(2)}
          isMoney
          currency={currency}
          icon={Coins}
          color="text-success"
        />
        <StatsCard
          title="Biggest Pot"
          value={dashboardMetrics.biggestPot.toFixed(2)}
          isMoney
          currency={currency}
          icon={Trophy}
          color="text-red-500"
        />
      </div>

      {/* Main Content Split */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-textMain flex items-center gap-2">
              <History className="text-textMuted" size={20} /> Recent Duels
            </h2>
            {bets.length > 5 && onViewAllDuels && (
              <button
                type="button"
                onClick={onViewAllDuels}
                className="text-xs font-bold text-red-500 hover:underline"
              >
                View all ({bets.length})
              </button>
            )}
          </div>
          <VersusBetList
            bets={bets.slice(0, 5)}
            players={players}
            currency={currency}
            onUpdateBet={onUpdateBet}
            onEditBet={onEditBet}
            onDeleteBet={onDeleteBet}
          />
        </div>

        {/* Separate Balances Panel */}
        <div className="space-y-4">
          <div className="bg-surface rounded-xl border border-borderBase overflow-hidden">
            <div className="px-5 py-3.5 border-b border-borderBase flex items-center justify-between">
              <h3 className="text-sm font-semibold text-textMain">Players</h3>
              <button
                type="button"
                onClick={() => setShowAddFriend(!showAddFriend)}
                className="text-xs font-medium text-red-600 dark:text-red-400 hover:underline flex items-center gap-1"
              >
                <UserPlus size={13} /> Add friend
              </button>
            </div>

            {showAddFriend && (
              <div className="px-5 py-3 border-b border-borderBase flex gap-2 bg-inputBg/50">
                <input
                  type="text"
                  value={newFriendName}
                  onChange={(e) => setNewFriendName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleCreateFriend()}
                  placeholder="Friend's name..."
                  autoFocus
                  className="flex-1 bg-inputBg border border-borderBase rounded-lg px-3 py-1.5 text-sm text-textMain focus:outline-none focus:border-red-500"
                />
                <button
                  type="button"
                  onClick={handleCreateFriend}
                  className="bg-red-600 text-white px-3 py-1.5 rounded-lg text-xs font-semibold hover:bg-red-700 transition-colors"
                >
                  Add
                </button>
              </div>
            )}

            <div className="divide-y divide-borderBase">
              {summaries.length === 0 && (
                <div className="px-5 py-6 text-center text-xs text-textMuted">
                  No players yet. Add players or join an online room.
                </div>
              )}
              {summaries.map((s) => {
                const isEditing = editingPlayerId === s.player.id;
                return (
                  <div
                    key={s.player.id}
                    className="px-5 py-3.5 space-y-1.5"
                  >
                    {isEditing ? (
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={editNameVal}
                          onChange={(e) => setEditNameVal(e.target.value)}
                          placeholder="Player name"
                          className="w-full bg-inputBg border border-borderBase rounded px-2.5 py-1.5 text-sm text-textMain focus:outline-none focus:border-red-500"
                        />
                        <div className="flex items-center gap-2">
                          <div className="relative flex-1">
                            <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-textMuted font-bold">
                              {symbol}
                            </span>
                            <input
                              type="number"
                              value={editBalVal}
                              onChange={(e) => setEditBalVal(e.target.value)}
                              className="w-full bg-inputBg border border-red-500 rounded pl-7 pr-2.5 py-1.5 text-sm font-mono font-bold text-textMain focus:outline-none"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => saveEditPlayer(s.player.id)}
                            className="p-1.5 rounded bg-red-600 text-white hover:bg-red-500 transition-colors"
                            title="Save"
                          >
                            <Check size={16} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingPlayerId(null)}
                            className="p-1.5 rounded bg-inputBg border border-borderBase text-textMuted hover:text-textMain"
                            title="Cancel"
                          >
                            <X size={16} />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-sm text-textMain">{s.player.name}</span>
                          <button
                            type="button"
                            onClick={() => startEditPlayer(s.player)}
                            className="text-textMuted hover:text-red-500 p-1 transition-colors"
                            title="Edit Name or Balance"
                          >
                            <Edit2 size={13} />
                          </button>
                        </div>
                        <div className="flex items-baseline justify-between">
                          <span className="text-lg font-bold font-mono tabular-nums text-textMain">
                            {symbol}{s.currentBalance.toFixed(2)}
                          </span>
                          <span
                            className={`text-xs font-mono font-bold ${
                              s.netProfit >= 0 ? 'text-success' : 'text-danger'
                            }`}
                          >
                            {s.netProfit >= 0 ? '+' : ''}
                            {symbol}{s.netProfit.toFixed(2)}
                          </span>
                        </div>
                        <div className="flex justify-between text-[11px] text-textMuted">
                          <span>{s.wins}W · {s.losses}L · {s.pushes}P</span>
                          {s.pendingStaked > 0 && (
                            <span className="text-orange-500 font-mono">
                              {symbol}{s.pendingStaked.toFixed(2)} in play
                            </span>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
