import React, { useState } from 'react';
import {
  Swords,
  Trophy,
  Clock,
  Check,
  XCircle,
  Ban,
  Gavel,
  Pencil,
  Trash2,
  Save,
  X,
  Lock,
  Info,
  Scale,
} from 'lucide-react';
import {
  CURRENCY_SYMBOLS,
  Currency,
  LegStatus,
  VersusBet,
  VersusBetStatus,
  VersusPlayer,
  calculateVersusStatus,
  formatMarketName,
} from '../types';
import { cleanNotes } from './SlipList';

interface VersusBetListProps {
  bets: VersusBet[];
  players: VersusPlayer[];
  currency: Currency;
  onUpdateBet: (updated: VersusBet) => void;
  onEditBet?: (bet: VersusBet) => void;
  onDeleteBet?: (betId: string) => void;
}

export const VersusBetList: React.FC<VersusBetListProps> = ({
  bets,
  players,
  currency,
  onUpdateBet,
  onEditBet,
  onDeleteBet,
}) => {
  const symbol = CURRENCY_SYMBOLS[currency];

  if (bets.length === 0) {
    return (
      <div className="text-center py-20 bg-surface rounded-xl border border-borderBase">
        <div className="inline-block p-4 rounded-full bg-red-500/10 mb-4">
          <Swords className="text-red-500" size={32} />
        </div>
        <h3 className="text-lg font-medium text-textMain">No versus bets yet</h3>
        <p className="text-textMuted mt-1">Challenge a friend on a fixture to start tracking head-to-head duels.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {bets.map((bet) => (
        <VersusBetCard
          key={bet.id}
          bet={bet}
          players={players}
          symbol={symbol}
          onUpdate={onUpdateBet}
          onEdit={onEditBet}
          onDelete={onDeleteBet}
        />
      ))}
    </div>
  );
};

interface VersusBetCardProps {
  bet: VersusBet;
  players: VersusPlayer[];
  symbol: string;
  onUpdate: (bet: VersusBet) => void;
  onEdit?: (bet: VersusBet) => void;
  onDelete?: (betId: string) => void;
}

const VersusBetCard: React.FC<VersusBetCardProps> = ({
  bet,
  players,
  symbol,
  onUpdate,
  onEdit,
  onDelete,
}) => {
  const [isSettling, setIsSettling] = useState(false);
  const [statusA, setStatusA] = useState<LegStatus>(bet.sideA.status);
  const [statusB, setStatusB] = useState<LegStatus>(bet.sideB.status);
  const [scoreInput, setScoreInput] = useState<string>(bet.sideA.resultScore || bet.sideB.resultScore || '');

  const playerA = players.find((p) => p.id === bet.sideA.playerId);
  const playerB = players.find((p) => p.id === bet.sideB.playerId);
  const nameA = playerA?.name || 'Player A';
  const nameB = playerB?.name || 'Player B';

  const totalPot = bet.sideA.stake + bet.sideB.stake;

  const getStatusBadge = () => {
    switch (bet.status) {
      case VersusBetStatus.PLAYER_A_WON:
        return {
          label: `${nameA} Won +${symbol}${bet.sideB.stake.toFixed(2)}`,
          cls: 'text-success bg-success/10 border-success/20',
          icon: <Trophy size={14} />,
        };
      case VersusBetStatus.PLAYER_B_WON:
        return {
          label: `${nameB} Won +${symbol}${bet.sideA.stake.toFixed(2)}`,
          cls: 'text-success bg-success/10 border-success/20',
          icon: <Trophy size={14} />,
        };
      case VersusBetStatus.PUSH:
        return {
          label: 'Push · Stakes Returned',
          cls: 'text-warning bg-warning/10 border-warning/20',
          icon: <Scale size={14} />,
        };
      case VersusBetStatus.VOID:
        return {
          label: 'Void · Refunded',
          cls: 'text-warning bg-warning/10 border-warning/20',
          icon: <Ban size={14} />,
        };
      default:
        return {
          label: `Pending · Pot ${symbol}${totalPot.toFixed(2)}`,
          cls: 'text-textMuted bg-inputBg border-borderBase',
          icon: <Clock size={14} />,
        };
    }
  };

  const getLegStatusColor = (status: LegStatus) => {
    switch (status) {
      case LegStatus.WON:
        return 'text-success bg-success/10 border-success/20';
      case LegStatus.LOST:
        return 'text-danger bg-danger/10 border-danger/20';
      case LegStatus.VOID:
        return 'text-warning bg-warning/10 border-warning/20';
      default:
        return 'text-textMuted bg-inputBg border-borderBase';
    }
  };

  const startSettling = () => {
    setStatusA(bet.sideA.status);
    setStatusB(bet.sideB.status);
    setScoreInput(bet.sideA.resultScore || bet.sideB.resultScore || '');
    setIsSettling(true);
  };

  const applyQuickOutcome = (outcome: 'A' | 'B' | 'PUSH' | 'VOID' | 'PENDING') => {
    if (outcome === 'A') {
      setStatusA(LegStatus.WON);
      setStatusB(LegStatus.LOST);
    } else if (outcome === 'B') {
      setStatusA(LegStatus.LOST);
      setStatusB(LegStatus.WON);
    } else if (outcome === 'PUSH') {
      setStatusA(LegStatus.LOST);
      setStatusB(LegStatus.LOST);
    } else if (outcome === 'VOID') {
      setStatusA(LegStatus.VOID);
      setStatusB(LegStatus.VOID);
    } else {
      setStatusA(LegStatus.PENDING);
      setStatusB(LegStatus.PENDING);
    }
  };

  const saveSettlement = () => {
    const nextBetStatus = calculateVersusStatus(statusA, statusB);
    onUpdate({
      ...bet,
      sideA: {
        ...bet.sideA,
        status: statusA,
        resultScore: scoreInput.trim() || undefined,
      },
      sideB: {
        ...bet.sideB,
        status: statusB,
        resultScore: scoreInput.trim() || undefined,
      },
      status: nextBetStatus,
      settledAt: nextBetStatus !== VersusBetStatus.PENDING ? Date.now() : undefined,
    });
    setIsSettling(false);
  };

  const badge = getStatusBadge();
  const displayScore = bet.sideA.resultScore || bet.sideB.resultScore || '';
  const notesA = cleanNotes(bet.sideA.notes);
  const notesB = cleanNotes(bet.sideB.notes);
  const displayNotes =
    notesA && notesB && notesA !== notesB ? `${nameA}: ${notesA} · ${nameB}: ${notesB}` : notesA || notesB;

  return (
    <div className="bg-surface rounded-xl border border-borderBase overflow-hidden">
      {/* Top Header Row */}
      <div className="px-4 py-3 sm:px-5 sm:py-3.5 border-b border-borderBase flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h4 className="font-semibold text-textMain text-sm sm:text-base">{bet.matchName}</h4>
            {displayScore && (
              <span className="text-xs font-mono font-semibold text-textMain tabular-nums">
                · {displayScore}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 text-xs text-textMuted flex-wrap mt-0.5">
            {bet.league && <span>{bet.league}</span>}
            {bet.league && <span aria-hidden="true">·</span>}
            <span className="font-mono tabular-nums">{bet.date}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">Pot {symbol}{totalPot.toFixed(2)}</span>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap justify-between sm:justify-end">
          <span
            className={`inline-flex items-center gap-1 text-xs font-semibold ${
              bet.status === VersusBetStatus.PLAYER_A_WON || bet.status === VersusBetStatus.PLAYER_B_WON
                ? 'text-success'
                : bet.status === VersusBetStatus.PUSH || bet.status === VersusBetStatus.VOID
                ? 'text-warning'
                : 'text-textMuted'
            }`}
          >
            {badge.icon}
            {badge.label}
          </span>

          {!isSettling && (
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={startSettling}
                className="p-1.5 rounded-md text-textMuted hover:text-red-500 hover:bg-red-500/10 transition-colors"
                title={bet.status === VersusBetStatus.PENDING ? 'Manual Settle' : 'Manual Settle (Override)'}
              >
                <Gavel size={15} />
              </button>
              {bet.status === VersusBetStatus.PENDING && onEdit && (
                <button
                  type="button"
                  onClick={() => onEdit(bet)}
                  className="p-1.5 rounded-md text-textMuted hover:text-textMain transition-colors"
                  title="Edit Duel"
                >
                  <Pencil size={13} />
                </button>
              )}
              {bet.status !== VersusBetStatus.PENDING && (
                <span
                  className="inline-flex items-center gap-1 text-xs text-textMuted px-1"
                  title="Settled and locked. Click Gavel to manually override."
                >
                  <Lock size={11} />
                </span>
              )}
              {onDelete && (
                <button
                  type="button"
                  onClick={() => onDelete(bet.id)}
                  className="p-1.5 rounded-md text-textMuted hover:text-danger transition-colors"
                  title="Delete Duel"
                >
                  <Trash2 size={13} />
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Side-by-Side Duel Body */}
      <div className="divide-y md:divide-y-0 md:divide-x divide-borderBase grid grid-cols-1 md:grid-cols-2 bg-inputBg/30">
        {/* Side A */}
        <div
          className={`px-4 py-3 sm:px-5 sm:py-3.5 flex flex-col justify-between gap-2 ${
            bet.status === VersusBetStatus.PLAYER_A_WON ? 'bg-success/[0.04]' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-sm text-textMain truncate">{nameA}</span>
            <span className={`text-[11px] font-mono font-semibold ${
              (isSettling ? statusA : bet.sideA.status) === LegStatus.WON
                ? 'text-success'
                : (isSettling ? statusA : bet.sideA.status) === LegStatus.LOST
                ? 'text-danger'
                : (isSettling ? statusA : bet.sideA.status) === LegStatus.VOID
                ? 'text-warning'
                : 'text-textMuted'
            }`}>
              {isSettling ? statusA : bet.sideA.status}
            </span>
          </div>
          <div className="space-y-0.5">
            <div className="text-xs text-textMuted">
              {bet.sideA.market === 'CUSTOM' && bet.sideA.customMarket
                ? bet.sideA.customMarket
                : formatMarketName(bet.sideA.market)}
            </div>
            <div className="text-sm font-semibold text-red-600 dark:text-red-400 flex items-center gap-2 flex-wrap">
              <span>{bet.sideA.selection}</span>
              {typeof bet.sideA.odds === 'number' && bet.sideA.odds >= 1 && (
                <span className="text-xs font-mono font-medium text-textMuted tabular-nums">
                  @{bet.sideA.odds.toFixed(2)}
                </span>
              )}
            </div>
          </div>
          <div className="flex items-center justify-between text-xs font-mono tabular-nums pt-1">
            <span className="text-textMuted">Stake {symbol}{bet.sideA.stake.toFixed(2)}</span>
            {bet.status === VersusBetStatus.PLAYER_A_WON && (
              <span className="font-semibold text-success">+{symbol}{bet.sideB.stake.toFixed(2)}</span>
            )}
            {bet.status === VersusBetStatus.PLAYER_B_WON && (
              <span className="font-semibold text-danger">-{symbol}{bet.sideA.stake.toFixed(2)}</span>
            )}
          </div>
        </div>

        {/* Side B */}
        <div
          className={`px-4 py-3 sm:px-5 sm:py-3.5 flex flex-col justify-between gap-2 ${
            bet.status === VersusBetStatus.PLAYER_B_WON ? 'bg-success/[0.04]' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-sm text-textMain truncate">{nameB}</span>
            <span className={`text-[11px] font-mono font-semibold ${
              (isSettling ? statusB : bet.sideB.status) === LegStatus.WON
                ? 'text-success'
                : (isSettling ? statusB : bet.sideB.status) === LegStatus.LOST
                ? 'text-danger'
                : (isSettling ? statusB : bet.sideB.status) === LegStatus.VOID
                ? 'text-warning'
                : 'text-textMuted'
            }`}>
              {isSettling ? statusB : bet.sideB.status}
            </span>
          </div>
          <div className="space-y-0.5">
            <div className="text-xs text-textMuted">
              {bet.sideB.market === 'CUSTOM' && bet.sideB.customMarket
                ? bet.sideB.customMarket
                : formatMarketName(bet.sideB.market)}
            </div>
            <div className="text-sm font-semibold text-orange-600 dark:text-orange-400 flex items-center gap-2 flex-wrap">
              <span>{bet.sideB.selection}</span>
              {typeof bet.sideB.odds === 'number' && bet.sideB.odds >= 1 && (
                <span className="text-xs font-mono font-medium text-textMuted tabular-nums">
                  @{bet.sideB.odds.toFixed(2)}
                </span>
              )}
            </div>
          </div>
          <div className="flex items-center justify-between text-xs font-mono tabular-nums pt-1">
            <span className="text-textMuted">Stake {symbol}{bet.sideB.stake.toFixed(2)}</span>
            {bet.status === VersusBetStatus.PLAYER_B_WON && (
              <span className="font-semibold text-success">+{symbol}{bet.sideA.stake.toFixed(2)}</span>
            )}
            {bet.status === VersusBetStatus.PLAYER_A_WON && (
              <span className="font-semibold text-danger">-{symbol}{bet.sideB.stake.toFixed(2)}</span>
            )}
          </div>
        </div>
      </div>

      {/* Notes & Manual Settlement Controls Wrapper */}
      {(isSettling || displayNotes) && (
      <div className="px-4 py-3 sm:px-5 border-t border-borderBase space-y-3">
        {/* Reasoning Note */}
        {!isSettling && displayNotes && (
          <div className="text-xs text-textMuted italic flex items-center gap-1.5 pt-1">
            <Info size={12} className="text-red-500 shrink-0" />
            <span>{displayNotes}</span>
          </div>
        )}

        {/* Manual Settlement Controls */}
        {isSettling && (
          <div className="p-4 rounded-lg bg-surface border border-red-500/30 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase text-textMain tracking-wider">Quick Settle Duel</span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => applyQuickOutcome('A')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                    statusA === LegStatus.WON && statusB === LegStatus.LOST
                      ? 'bg-success text-white border-success'
                      : 'bg-inputBg text-textMain border-borderBase hover:border-success'
                  }`}
                >
                  {nameA} Won
                </button>
                <button
                  type="button"
                  onClick={() => applyQuickOutcome('B')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                    statusB === LegStatus.WON && statusA === LegStatus.LOST
                      ? 'bg-success text-white border-success'
                      : 'bg-inputBg text-textMain border-borderBase hover:border-success'
                  }`}
                >
                  {nameB} Won
                </button>
                <button
                  type="button"
                  onClick={() => applyQuickOutcome('PUSH')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                    statusA === LegStatus.LOST && statusB === LegStatus.LOST
                      ? 'bg-warning text-white border-warning'
                      : 'bg-inputBg text-textMain border-borderBase hover:border-warning'
                  }`}
                >
                  Push / Draw
                </button>
                <button
                  type="button"
                  onClick={() => applyQuickOutcome('VOID')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                    statusA === LegStatus.VOID && statusB === LegStatus.VOID
                      ? 'bg-warning text-white border-warning'
                      : 'bg-inputBg text-textMain border-borderBase hover:border-warning'
                  }`}
                >
                  Void
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
              <div className="space-y-1">
                <label className="text-[11px] font-bold uppercase text-textMuted block">{nameA} Outcome</label>
                <div className="flex gap-1 bg-inputBg p-1 rounded-lg border border-borderBase">
                  {[
                    { st: LegStatus.WON, icon: Check, label: 'Won', activeCls: 'bg-success text-white' },
                    { st: LegStatus.LOST, icon: XCircle, label: 'Lost', activeCls: 'bg-danger text-white' },
                    { st: LegStatus.VOID, icon: Ban, label: 'Void', activeCls: 'bg-warning text-white' },
                    { st: LegStatus.PENDING, icon: Clock, label: 'Pending', activeCls: 'bg-surface text-textMain' },
                  ].map(({ st, icon: Icon, label, activeCls }) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusA(st)}
                      title={label}
                      className={`flex-1 py-1.5 rounded flex items-center justify-center ${
                        statusA === st ? activeCls : 'text-textMuted hover:text-textMain'
                      }`}
                    >
                      <Icon size={14} />
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold uppercase text-textMuted block">{nameB} Outcome</label>
                <div className="flex gap-1 bg-inputBg p-1 rounded-lg border border-borderBase">
                  {[
                    { st: LegStatus.WON, icon: Check, label: 'Won', activeCls: 'bg-success text-white' },
                    { st: LegStatus.LOST, icon: XCircle, label: 'Lost', activeCls: 'bg-danger text-white' },
                    { st: LegStatus.VOID, icon: Ban, label: 'Void', activeCls: 'bg-warning text-white' },
                    { st: LegStatus.PENDING, icon: Clock, label: 'Pending', activeCls: 'bg-surface text-textMain' },
                  ].map(({ st, icon: Icon, label, activeCls }) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusB(st)}
                      title={label}
                      className={`flex-1 py-1.5 rounded flex items-center justify-center ${
                        statusB === st ? activeCls : 'text-textMuted hover:text-textMain'
                      }`}
                    >
                      <Icon size={14} />
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold uppercase text-textMuted block">Final Score (Optional)</label>
                <input
                  type="text"
                  value={scoreInput}
                  onChange={(e) => setScoreInput(e.target.value)}
                  placeholder="e.g. 2-1 FT"
                  className="w-full bg-inputBg border border-borderBase rounded-lg px-3 py-1.5 text-sm text-textMain focus:outline-none focus:border-red-500"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-borderBase/60">
              <button
                type="button"
                onClick={() => setIsSettling(false)}
                className="px-4 py-1.5 rounded-lg bg-inputBg border border-borderBase text-textMuted hover:text-textMain text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveSettlement}
                className="px-5 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors"
              >
                <Save size={14} /> Save Result
              </button>
            </div>
          </div>
        )}
      </div>
      )}
    </div>
  );
};
