import React, { useState } from 'react';
import {
  Swords,
  Trophy,
  Clock,
  Check,
  XCircle,
  Ban,
  Gavel,
  RefreshCw,
  Pencil,
  Trash2,
  Save,
  X,
  Lock,
  AlertTriangle,
  Info,
  Scale,
} from 'lucide-react';
import {
  CURRENCY_SYMBOLS,
  Currency,
  Leg,
  LegStatus,
  VersusBet,
  VersusBetStatus,
  VersusPlayer,
  calculateVersusStatus,
  formatMarketName,
} from '../types';
import { validateLegsWithGemini } from '../services/geminiService';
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
  const [checking, setChecking] = useState(false);
  const [isSettling, setIsSettling] = useState(false);
  const [statusA, setStatusA] = useState<LegStatus>(bet.sideA.status);
  const [statusB, setStatusB] = useState<LegStatus>(bet.sideB.status);
  const [scoreInput, setScoreInput] = useState<string>(bet.sideA.resultScore || bet.sideB.resultScore || '');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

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

  const handleAICheck = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (checking) return;
    setChecking(true);
    setErrorMessage(null);

    try {
      const virtualLegs: Leg[] = [
        {
          id: `${bet.id}__A`,
          matchName: bet.matchName,
          league: bet.league,
          date: bet.date,
          type: bet.sideA.market,
          selection: bet.sideA.selection,
          status: bet.sideA.status,
        },
        {
          id: `${bet.id}__B`,
          matchName: bet.matchName,
          league: bet.league,
          date: bet.date,
          type: bet.sideB.market,
          selection: bet.sideB.selection,
          status: bet.sideB.status,
        },
      ];

      const response = await validateLegsWithGemini(virtualLegs);
      const results = Array.isArray(response?.results) ? response.results : [];
      const sources = Array.isArray(response?.sources) ? response.sources : [];

      const updateA = results.find((r) => r.legId === `${bet.id}__A`);
      const updateB = results.find((r) => r.legId === `${bet.id}__B`);

      const parseStatus = (raw: any, fallback: LegStatus): LegStatus => {
        const val = String(raw || '').toUpperCase().trim();
        if (val === 'WON') return LegStatus.WON;
        if (val === 'LOST') return LegStatus.LOST;
        if (val === 'VOID') return LegStatus.VOID;
        if (val === 'PENDING') return LegStatus.PENDING;
        return fallback;
      };

      const nextStatusA = updateA ? parseStatus(updateA.status, bet.sideA.status) : bet.sideA.status;
      const nextStatusB = updateB ? parseStatus(updateB.status, bet.sideB.status) : bet.sideB.status;

      const nextBetStatus = calculateVersusStatus(nextStatusA, nextStatusB);

      onUpdate({
        ...bet,
        sideA: {
          ...bet.sideA,
          status: nextStatusA,
          resultScore: updateA?.score || bet.sideA.resultScore,
          notes: cleanNotes((updateA as any)?.reason || bet.sideA.notes),
        },
        sideB: {
          ...bet.sideB,
          status: nextStatusB,
          resultScore: updateB?.score || bet.sideB.resultScore,
          notes: cleanNotes((updateB as any)?.reason || bet.sideB.notes),
        },
        status: nextBetStatus,
        settledAt: nextBetStatus !== VersusBetStatus.PENDING ? Date.now() : undefined,
        groundingUrls: Array.from(new Set([...(bet.groundingUrls || []), ...sources])),
      });
    } catch (error: any) {
      const msg = String(error?.message || error);
      if (msg.includes('invalid') || msg.includes('API_KEY_INVALID')) {
        setErrorMessage('Gemini API key is invalid or incomplete. Please verify your GEMINI_API_KEY.');
      } else if (msg.includes('leaked') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
        setErrorMessage('API key reported as leaked by Google. Settle manually or update GEMINI_API_KEY.');
      } else if (msg.includes('configured') || msg.includes('missing') || msg.includes('API key')) {
        setErrorMessage('Gemini API key is not configured. Please settle manually using the Gavel icon.');
      } else if (msg.includes('429') || msg.includes('quota') || msg.includes('exhausted') || msg.includes('LIMIT')) {
        setErrorMessage('Gemini API rate limit reached (429). Please wait or settle manually with the Gavel icon.');
      } else {
        setErrorMessage('Verification failed. Please check connection or settle manually with the Gavel icon.');
      }
    } finally {
      setChecking(false);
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
  const displayNotes = cleanNotes(bet.sideA.notes || bet.sideB.notes);

  return (
    <div
      className={`bg-surface rounded-xl border transition-all overflow-hidden ${
        bet.status === VersusBetStatus.PLAYER_A_WON || bet.status === VersusBetStatus.PLAYER_B_WON
          ? 'border-success/30'
          : bet.status === VersusBetStatus.PUSH || bet.status === VersusBetStatus.VOID
          ? 'border-warning/30'
          : 'border-borderBase'
      }`}
    >
      {/* Top Header Row */}
      <div className="p-4 sm:p-5 border-b border-borderBase/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h4 className="font-bold text-textMain text-base sm:text-lg">{bet.matchName}</h4>
            {displayScore && (
              <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-inputBg border border-borderBase text-textMain">
                {displayScore}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 text-xs text-textMuted flex-wrap">
            {bet.league && <span className="font-medium text-red-600 dark:text-red-400">{bet.league}</span>}
            {bet.league && <span aria-hidden="true">·</span>}
            <span>{bet.date}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">Pot {symbol}{totalPot.toFixed(2)}</span>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap justify-between sm:justify-end">
          <span
            className={`inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-lg border ${badge.cls}`}
          >
            {badge.icon}
            {badge.label}
          </span>

          {!isSettling && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={startSettling}
                className="p-2 rounded-lg text-textMuted hover:text-red-500 hover:bg-red-500/10 transition-colors"
                title={bet.status === VersusBetStatus.PENDING ? 'Manual Settle' : 'Manual Settle (Override)'}
              >
                <Gavel size={16} />
              </button>
              {bet.status === VersusBetStatus.PENDING && (
                <button
                  type="button"
                  onClick={handleAICheck}
                  disabled={checking}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wide transition-all ${
                    checking
                      ? 'bg-inputBg text-textMuted'
                      : 'bg-red-500/15 text-red-600 dark:text-red-400 hover:bg-red-500/25'
                  }`}
                >
                  <RefreshCw size={13} className={checking ? 'animate-spin' : ''} />
                  {checking ? 'Checking...' : 'Check'}
                </button>
              )}
              {bet.status === VersusBetStatus.PENDING && onEdit && (
                <button
                  type="button"
                  onClick={() => onEdit(bet)}
                  className="p-2 rounded-lg text-textMuted hover:text-textMain transition-colors"
                  title="Edit Duel"
                >
                  <Pencil size={14} />
                </button>
              )}
              {bet.status !== VersusBetStatus.PENDING && (
                <span
                  className="flex items-center gap-1 text-xs font-semibold text-textMuted px-2 py-1"
                  title="Settled and locked. Click Gavel to manually override."
                >
                  <Lock size={12} /> Locked
                </span>
              )}
              {onDelete && (
                <button
                  type="button"
                  onClick={() => onDelete(bet.id)}
                  className="p-2 rounded-lg text-textMuted hover:text-danger transition-colors"
                  title="Delete Duel"
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {errorMessage && (
        <div className="mx-4 mt-3 p-3 rounded-lg border border-danger/30 bg-danger/5 text-xs text-textMain flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle size={14} className="text-danger shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="text-textMuted hover:text-textMain shrink-0"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Side-by-Side Duel Body */}
      <div className="p-4 sm:p-5 bg-background/30 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-11 gap-3 items-stretch">
          {/* Side A */}
          <div
            className={`md:col-span-5 p-3.5 rounded-lg border flex flex-col justify-between gap-2 ${
              bet.status === VersusBetStatus.PLAYER_A_WON
                ? 'bg-success/5 border-success/40'
                : bet.status === VersusBetStatus.PLAYER_B_WON
                ? 'bg-danger/5 border-danger/30'
                : 'bg-inputBg border-borderBase'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-sm text-textMain truncate">{nameA}</span>
              <span className={`text-[11px] font-bold px-2 py-0.5 rounded border ${getLegStatusColor(isSettling ? statusA : bet.sideA.status)}`}>
                {isSettling ? statusA : bet.sideA.status}
              </span>
            </div>
            <div className="space-y-1">
              <div className="text-xs text-textMuted">{formatMarketName(bet.sideA.market)}</div>
              <div className="text-sm font-bold text-red-600 dark:text-red-400">{bet.sideA.selection}</div>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-borderBase/60 text-xs">
              <span className="text-textMuted">Portion: <span className="font-mono font-semibold text-textMain">{symbol}{bet.sideA.stake.toFixed(2)}</span></span>
              {bet.status === VersusBetStatus.PLAYER_A_WON && (
                <span className="font-mono font-bold text-success">+{symbol}{bet.sideB.stake.toFixed(2)}</span>
              )}
              {bet.status === VersusBetStatus.PLAYER_B_WON && (
                <span className="font-mono font-bold text-danger">-{symbol}{bet.sideA.stake.toFixed(2)}</span>
              )}
            </div>
          </div>

          <div className="md:col-span-1 flex items-center justify-center">
            <span className="text-xs font-bold text-red-500 uppercase tracking-wider">VS</span>
          </div>

          {/* Side B */}
          <div
            className={`md:col-span-5 p-3.5 rounded-lg border flex flex-col justify-between gap-2 ${
              bet.status === VersusBetStatus.PLAYER_B_WON
                ? 'bg-success/5 border-success/40'
                : bet.status === VersusBetStatus.PLAYER_A_WON
                ? 'bg-danger/5 border-danger/30'
                : 'bg-inputBg border-borderBase'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-sm text-textMain truncate">{nameB}</span>
              <span className={`text-[11px] font-bold px-2 py-0.5 rounded border ${getLegStatusColor(isSettling ? statusB : bet.sideB.status)}`}>
                {isSettling ? statusB : bet.sideB.status}
              </span>
            </div>
            <div className="space-y-1">
              <div className="text-xs text-textMuted">{formatMarketName(bet.sideB.market)}</div>
              <div className="text-sm font-bold text-orange-600 dark:text-orange-400">{bet.sideB.selection}</div>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-borderBase/60 text-xs">
              <span className="text-textMuted">Portion: <span className="font-mono font-semibold text-textMain">{symbol}{bet.sideB.stake.toFixed(2)}</span></span>
              {bet.status === VersusBetStatus.PLAYER_B_WON && (
                <span className="font-mono font-bold text-success">+{symbol}{bet.sideA.stake.toFixed(2)}</span>
              )}
              {bet.status === VersusBetStatus.PLAYER_A_WON && (
                <span className="font-mono font-bold text-danger">-{symbol}{bet.sideB.stake.toFixed(2)}</span>
              )}
            </div>
          </div>
        </div>

        {/* AI Reasoning Note */}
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
    </div>
  );
};
