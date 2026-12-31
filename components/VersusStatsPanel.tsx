import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  TrendingUp,
  Trophy,
  PieChart,
  Globe,
  Swords,
  UserPlus,
  Edit2,
  Check,
  X,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  CURRENCY_SYMBOLS,
  Currency,
  LegStatus,
  VersusBet,
  VersusBetStatus,
  VersusPlayer,
  VersusPlayerSummary,
  calculateVersusPlayerBalance,
  formatMarketName,
  getPlayerNetForBet,
} from '../types';

interface VersusStatsPanelProps {
  bets: VersusBet[];
  players: VersusPlayer[];
  currency: Currency;
  onRenamePlayer?: (playerId: string, name: string) => void;
  onSetPlayerBalance?: (playerId: string, newBalance: number) => void;
  onAddPlayer?: (name: string) => void;
}

const CHART_COLORS = ['#dc2626', '#f97316', '#10b981', '#ec4899', '#8b5cf6'];

export const buildPlayerSummaries = (
  players: VersusPlayer[],
  bets: VersusBet[]
): VersusPlayerSummary[] => {
  return players.map((player) => {
    const { currentBalance, pendingStaked, netProfit } = calculateVersusPlayerBalance(player, bets);

    const playerBets = bets.filter(
      (b) => b.sideA.playerId === player.id || b.sideB.playerId === player.id
    );
    const settledBets = playerBets.filter((b) => b.status !== VersusBetStatus.PENDING);

    let wins = 0;
    let losses = 0;
    let pushes = 0;
    let totalWagered = 0;
    let biggestWin = 0;

    playerBets.forEach((b) => {
      const isA = b.sideA.playerId === player.id;
      totalWagered += isA ? b.sideA.stake : b.sideB.stake;
    });

    settledBets.forEach((b) => {
      const isA = b.sideA.playerId === player.id;
      if (
        (isA && b.status === VersusBetStatus.PLAYER_A_WON) ||
        (!isA && b.status === VersusBetStatus.PLAYER_B_WON)
      ) {
        wins += 1;
        const wonAmount = isA ? b.sideB.stake : b.sideA.stake;
        if (wonAmount > biggestWin) biggestWin = wonAmount;
      } else if (
        (isA && b.status === VersusBetStatus.PLAYER_B_WON) ||
        (!isA && b.status === VersusBetStatus.PLAYER_A_WON)
      ) {
        losses += 1;
      } else {
        pushes += 1;
      }
    });

    const decidedCount = wins + losses;
    const winRate = decidedCount > 0 ? (wins / decidedCount) * 100 : 0;

    const form: ('W' | 'L' | 'P')[] = [...settledBets]
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 10)
      .map((b) => {
        const isA = b.sideA.playerId === player.id;
        if (
          (isA && b.status === VersusBetStatus.PLAYER_A_WON) ||
          (!isA && b.status === VersusBetStatus.PLAYER_B_WON)
        ) {
          return 'W';
        }
        if (
          (isA && b.status === VersusBetStatus.PLAYER_B_WON) ||
          (!isA && b.status === VersusBetStatus.PLAYER_A_WON)
        ) {
          return 'L';
        }
        return 'P';
      });

    return {
      player,
      currentBalance,
      pendingStaked,
      wins,
      losses,
      pushes,
      totalSettled: settledBets.length,
      winRate,
      netProfit,
      totalWagered,
      biggestWin,
      form,
    };
  });
};

export const VersusStatsPanel: React.FC<VersusStatsPanelProps> = ({
  bets,
  players,
  currency,
  onRenamePlayer,
  onSetPlayerBalance,
  onAddPlayer,
}) => {
  const symbol = CURRENCY_SYMBOLS[currency];
  const [editingPlayerId, setEditingPlayerId] = useState<string | null>(null);
  const [editNameVal, setEditNameVal] = useState('');
  const [editBalVal, setEditBalVal] = useState('');
  const [showAddPlayer, setShowAddPlayer] = useState(false);
  const [newPlayerName, setNewPlayerName] = useState('');

  const startEditPlayer = (player: VersusPlayer) => {
    const { currentBalance } = calculateVersusPlayerBalance(player, bets);
    setEditingPlayerId(player.id);
    setEditNameVal(player.name);
    setEditBalVal(currentBalance.toFixed(2));
  };

  const saveEditPlayer = (playerId: string) => {
    if (editNameVal.trim() && onRenamePlayer) {
      onRenamePlayer(playerId, editNameVal.trim());
    }
    const parsedBal = parseFloat(editBalVal);
    if (!isNaN(parsedBal) && onSetPlayerBalance) {
      onSetPlayerBalance(playerId, parsedBal);
    }
    setEditingPlayerId(null);
  };

  const handleCreatePlayer = () => {
    if (!newPlayerName.trim() || !onAddPlayer) return;
    onAddPlayer(newPlayerName.trim());
    setNewPlayerName('');
    setShowAddPlayer(false);
  };

  const analytics = useMemo(() => {
    const summaries = buildPlayerSummaries(players, bets);
    const settledBets = bets.filter((b) => b.status !== VersusBetStatus.PENDING);

    const totalPotVolume = settledBets.reduce(
      (acc, b) => acc + b.sideA.stake + b.sideB.stake,
      0
    );
    const largestPot = settledBets.reduce(
      (max, b) => Math.max(max, b.sideA.stake + b.sideB.stake),
      0
    );

    const chronologicalSettled = [...settledBets].sort(
      (a, b) => (a.settledAt || a.createdAt) - (b.settledAt || b.createdAt)
    );

    // Build cumulative balance curve per player
    const runningBalances: Record<string, number> = {};
    players.forEach((p) => {
      runningBalances[p.id] = p.startingBalance;
    });

    const startPoint: Record<string, any> = {
      name: 'Start',
      fixture: 'Starting Balances',
    };
    players.forEach((p) => {
      startPoint[p.id] = Number(p.startingBalance.toFixed(2));
    });

    const balanceChartData = [
      startPoint,
      ...chronologicalSettled.map((bet, idx) => {
        players.forEach((p) => {
          runningBalances[p.id] += getPlayerNetForBet(bet, p.id);
        });
        const point: Record<string, any> = {
          name: `Duel #${idx + 1}`,
          fixture: bet.matchName,
          date: bet.date,
        };
        players.forEach((p) => {
          point[p.id] = Number(runningBalances[p.id].toFixed(2));
        });
        return point;
      }),
    ];

    // Market & League breakdown across all settled sides
    const marketCounts: Record<string, { total: number; decisive: number }> = {};
    const leagueCounts: Record<string, { total: number; pot: number }> = {};

    settledBets.forEach((bet) => {
      const mKey =
        bet.sideA.market === bet.sideB.market
          ? bet.sideA.market
          : `${bet.sideA.market}`;
      if (!marketCounts[mKey]) marketCounts[mKey] = { total: 0, decisive: 0 };
      marketCounts[mKey].total += 1;
      if (
        bet.status === VersusBetStatus.PLAYER_A_WON ||
        bet.status === VersusBetStatus.PLAYER_B_WON
      ) {
        marketCounts[mKey].decisive += 1;
      }

      const lKey = bet.league?.trim() || 'Unspecified';
      if (!leagueCounts[lKey]) leagueCounts[lKey] = { total: 0, pot: 0 };
      leagueCounts[lKey].total += 1;
      leagueCounts[lKey].pot += bet.sideA.stake + bet.sideB.stake;
    });

    const topMarkets = Object.entries(marketCounts)
      .map(([type, data]) => ({
        type,
        total: data.total,
        decisive: data.decisive,
      }))
      .sort((a, b) => b.total - a.total);

    const topLeagues = Object.entries(leagueCounts)
      .map(([name, data]) => ({
        name,
        total: data.total,
        pot: data.pot,
      }))
      .sort((a, b) => b.pot - a.pot || b.total - a.total);

    const leader = [...summaries].sort((a, b) => b.netProfit - a.netProfit)[0];

    return {
      summaries,
      totalSettled: settledBets.length,
      totalPotVolume,
      largestPot,
      balanceChartData,
      topMarkets,
      topLeagues,
      leader,
    };
  }, [bets, players]);

  const playerBalancesCard = (
    <div className="bg-surface rounded-xl border border-borderBase overflow-hidden">
      <div className="px-5 py-3.5 border-b border-borderBase flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-textMain">Player Balances</h3>
        {onAddPlayer && (
          <button
            type="button"
            onClick={() => setShowAddPlayer(!showAddPlayer)}
            className="text-xs font-medium text-red-600 dark:text-red-400 hover:underline flex items-center gap-1 whitespace-nowrap"
          >
            <UserPlus size={13} /> Add player
          </button>
        )}
      </div>

      {showAddPlayer && onAddPlayer && (
        <div className="px-5 py-3 border-b border-borderBase flex gap-2 bg-inputBg/50">
          <input
            type="text"
            value={newPlayerName}
            onChange={(e) => setNewPlayerName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleCreatePlayer()}
            placeholder="Player name..."
            autoFocus
            className="flex-1 bg-inputBg border border-borderBase rounded-lg px-3 py-1.5 text-sm text-textMain focus:outline-none focus:border-red-500"
          />
          <button
            type="button"
            onClick={handleCreatePlayer}
            className="bg-red-600 text-white px-3.5 py-1.5 rounded-lg text-xs font-semibold hover:bg-red-700 transition-colors"
          >
            Add
          </button>
        </div>
      )}

      {analytics.summaries.length === 0 ? (
        <div className="px-5 py-6 text-center text-xs text-textMuted">
          No players yet. Add players or join an online room.
        </div>
      ) : (
        <div className={`grid grid-cols-1 ${analytics.summaries.length >= 2 ? 'sm:grid-cols-2' : ''} ${analytics.summaries.length >= 3 ? 'lg:grid-cols-3' : ''} divide-y sm:divide-y-0 sm:divide-x divide-borderBase`}>
          {analytics.summaries.map((s) => {
            const isEditing = editingPlayerId === s.player.id;
            const canEdit = Boolean(onRenamePlayer || onSetPlayerBalance);
            return (
              <div key={s.player.id} className="px-5 py-4 space-y-1.5">
                {isEditing ? (
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={editNameVal}
                      onChange={(e) => setEditNameVal(e.target.value)}
                      placeholder="Player name"
                      className="w-full bg-inputBg border border-borderBase rounded-md px-2.5 py-1.5 text-sm text-textMain focus:outline-none focus:border-red-500"
                    />
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-textMuted font-semibold">
                          {symbol}
                        </span>
                        <input
                          type="number"
                          value={editBalVal}
                          onChange={(e) => setEditBalVal(e.target.value)}
                          className="w-full bg-inputBg border border-red-500 rounded-md pl-7 pr-2.5 py-1.5 text-sm font-mono font-semibold text-textMain focus:outline-none"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => saveEditPlayer(s.player.id)}
                        className="p-1.5 rounded-md bg-red-600 text-white hover:bg-red-700 transition-colors"
                        title="Save"
                      >
                        <Check size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingPlayerId(null)}
                        className="p-1.5 rounded-md bg-inputBg border border-borderBase text-textMuted hover:text-textMain"
                        title="Cancel"
                      >
                        <X size={15} />
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-textMain truncate">{s.player.name}</span>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => startEditPlayer(s.player)}
                          className="text-textMuted hover:text-red-500 p-1 transition-colors shrink-0"
                          title="Edit Name or Balance"
                        >
                          <Edit2 size={13} />
                        </button>
                      )}
                    </div>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-display text-2xl sm:text-3xl font-bold tabular-nums text-textMain leading-none">
                        {symbol}{s.currentBalance.toFixed(2)}
                      </span>
                      <span className={`text-xs font-mono font-semibold tabular-nums ${s.netProfit >= 0 ? 'text-success' : 'text-danger'}`}>
                        {s.netProfit >= 0 ? '+' : ''}{symbol}{s.netProfit.toFixed(2)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-textMuted font-mono tabular-nums pt-0.5">
                      <span>{s.wins}W · {s.losses}L · {s.pushes}P</span>
                      {s.pendingStaked > 0 && (
                        <span className="text-orange-500">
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
      )}
    </div>
  );

  if (analytics.totalSettled === 0) {
    return (
      <div className="space-y-6 animate-fade-in">
        {playerBalancesCard}
        <div className="flex flex-col items-center justify-center py-16 bg-surface rounded-xl border border-borderBase text-center px-6">
          <div className="p-4 rounded-full bg-red-500/10 mb-4">
            <BarChart3 className="text-red-500" size={32} />
          </div>
          <h3 className="text-lg font-semibold text-textMain">No Versus Analytics Yet</h3>
          <p className="text-sm text-textMuted max-w-sm mt-1.5">
            Settle head-to-head duels to see balance curves, win rates, and rivalry standings here.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-surface p-5 sm:p-6 rounded-xl border border-borderBase">
          <div className="flex justify-between items-start mb-2">
            <span className="text-textMuted text-xs font-medium">Leading Rivalry</span>
            <Trophy size={16} className="text-warning shrink-0" />
          </div>
          <div className="flex flex-col">
            <span className="text-2xl font-semibold text-textMain truncate">
              {analytics.leader?.player.name || '—'}
            </span>
            <span className={`text-xs font-mono font-semibold tabular-nums mt-1 ${(analytics.leader?.netProfit || 0) >= 0 ? 'text-success' : 'text-danger'}`}>
              {(analytics.leader?.netProfit || 0) >= 0 ? '+' : ''}
              {symbol}{(analytics.leader?.netProfit || 0).toFixed(2)} net
            </span>
          </div>
        </div>

        <div className="bg-surface p-5 sm:p-6 rounded-xl border border-borderBase">
          <div className="flex justify-between items-start mb-2">
            <span className="text-textMuted text-xs font-medium">Biggest Pot</span>
            <Swords size={16} className="text-orange-500 shrink-0" />
          </div>
          <div className="flex flex-col">
            <span className="text-2xl font-semibold text-textMain font-mono tabular-nums">
              {symbol}{analytics.largestPot.toFixed(2)}
            </span>
            <span className="text-xs text-textMuted mt-1">Highest single fixture stake pot</span>
          </div>
        </div>
      </div>

      {/* Player Balances */}
      {playerBalancesCard}

      {/* Player Balance Curve */}
      <div className="bg-surface rounded-xl border border-borderBase p-6">
        <h3 className="text-lg font-bold text-textMain mb-2 flex items-center gap-2">
          <TrendingUp size={20} className="text-red-500" /> Player Balance Progression
        </h3>
        <p className="text-xs text-textMuted mb-6">
          Compare each player&apos;s separate Versus balance as bet portions transfer between friends.
        </p>
        <div className="h-[290px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={analytics.balanceChartData}
              margin={{ top: 10, right: 20, left: 0, bottom: 0 }}
            >
              <CartesianGrid stroke="#334155" strokeDasharray="3 3" opacity={0.3} />
              <XAxis
                dataKey="name"
                stroke="#94a3b8"
                fontSize={11}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                stroke="#94a3b8"
                fontSize={11}
                tickLine={false}
                axisLine={false}
                tickFormatter={(val) => `${symbol}${val}`}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-base)',
                  borderRadius: '0.75rem',
                  color: 'var(--text-main)',
                  fontSize: '12px',
                }}
                formatter={(value: any, name: any) => {
                  const player = players.find((p) => p.id === name);
                  return [`${symbol}${Number(value).toFixed(2)}`, player?.name || name];
                }}
                labelFormatter={(label, payload) => {
                  const fixture = payload?.[0]?.payload?.fixture;
                  return fixture ? `${label} · ${fixture}` : label;
                }}
              />
              <Legend
                formatter={(value) => players.find((p) => p.id === value)?.name || value}
              />
              {players.map((player, index) => (
                <Line
                  key={player.id}
                  type="monotone"
                  dataKey={player.id}
                  name={player.id}
                  stroke={player.color || CHART_COLORS[index % CHART_COLORS.length]}
                  strokeWidth={3}
                  dot={{ r: 3 }}
                  activeDot={{ r: 6 }}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Player Standings Table */}
      <div className="bg-surface rounded-xl border border-borderBase p-6">
        <h3 className="text-lg font-bold text-textMain mb-4 flex items-center gap-2">
          <Trophy size={20} className="text-red-500" /> Player Standings &amp; Form
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-borderBase text-xs text-textMuted uppercase">
                <th className="py-3 pr-4">Player</th>
                <th className="py-3 px-4">Balance</th>
                <th className="py-3 px-4">Net P/L</th>
                <th className="py-3 px-4">Record (W-L-P)</th>
                <th className="py-3 px-4">Win Rate</th>
                <th className="py-3 px-4">Biggest Win</th>
                <th className="py-3 pl-4">Form</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-borderBase/60 text-sm">
              {[...analytics.summaries]
                .sort((a, b) => b.netProfit - a.netProfit)
                .map((s) => (
                  <tr key={s.player.id} className="hover:bg-inputBg/40 transition-colors">
                    <td className="py-3.5 pr-4 font-bold text-textMain">{s.player.name}</td>
                    <td className="py-3.5 px-4 font-mono tabular-nums font-semibold text-textMain">
                      {symbol}{s.currentBalance.toFixed(2)}
                    </td>
                    <td
                      className={`py-3.5 px-4 font-mono tabular-nums font-bold ${
                        s.netProfit >= 0 ? 'text-success' : 'text-danger'
                      }`}
                    >
                      {s.netProfit >= 0 ? '+' : ''}
                      {symbol}{s.netProfit.toFixed(2)}
                    </td>
                    <td className="py-3.5 px-4 font-mono tabular-nums text-textMuted">
                      {s.wins}W - {s.losses}L - {s.pushes}P
                    </td>
                    <td className="py-3.5 px-4 font-mono tabular-nums font-bold text-textMain">
                      {s.winRate.toFixed(1)}%
                    </td>
                    <td className="py-3.5 px-4 font-mono tabular-nums text-success font-semibold">
                      {s.biggestWin > 0 ? `+${symbol}${s.biggestWin.toFixed(2)}` : '—'}
                    </td>
                    <td className="py-3.5 pl-4">
                      <div className="flex items-center gap-1">
                        {s.form.length === 0 ? (
                          <span className="text-xs text-textMuted italic">—</span>
                        ) : (
                          s.form.slice(0, 6).map((res, idx) => (
                            <span
                              key={idx}
                              className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold ${
                                res === 'W'
                                  ? 'bg-success text-white'
                                  : res === 'L'
                                  ? 'bg-danger text-white'
                                  : 'bg-inputBg text-textMuted border border-borderBase'
                              }`}
                            >
                              {res}
                            </span>
                          ))
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Markets & Leagues */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-surface rounded-xl border border-borderBase p-6">
          <h3 className="text-lg font-bold text-textMain mb-4 flex items-center gap-2">
            <PieChart size={18} className="text-textMuted" /> Popular Duel Markets
          </h3>
          <div className="space-y-4">
            {analytics.topMarkets.map((m) => (
              <div key={m.type} className="space-y-1.5">
                <div className="flex justify-between text-sm">
                  <span className="font-medium text-textMain">{formatMarketName(m.type)}</span>
                  <span className="text-xs text-textMuted font-mono">
                    {m.total} duel{m.total === 1 ? '' : 's'} ({m.decisive} decided)
                  </span>
                </div>
                <div className="w-full bg-inputBg rounded-full h-2 overflow-hidden">
                  <div
                    className="h-full bg-red-600 rounded-full"
                    style={{ width: `${(m.total / analytics.totalSettled) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-surface rounded-xl border border-borderBase p-6">
          <h3 className="text-lg font-bold text-textMain mb-4 flex items-center gap-2">
            <Globe size={18} className="text-textMuted" /> Duel Leagues &amp; Competitions
          </h3>
          <div className="space-y-4">
            {analytics.topLeagues.map((l) => (
              <div key={l.name} className="space-y-1.5">
                <div className="flex justify-between text-sm">
                  <span className="font-medium text-textMain truncate max-w-[180px]">{l.name}</span>
                  <span className="text-xs text-textMuted font-mono">
                    {l.total} duel{l.total === 1 ? '' : 's'} · {symbol}{l.pot.toFixed(2)} pot
                  </span>
                </div>
                <div className="w-full bg-inputBg rounded-full h-2 overflow-hidden">
                  <div
                    className="h-full bg-orange-500 rounded-full"
                    style={{
                      width: `${analytics.totalPotVolume > 0 ? (l.pot / analytics.totalPotVolume) * 100 : 0}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
