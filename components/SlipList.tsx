
import React, { useState, useEffect } from 'react';
import { ChevronDown, ChevronUp, Trophy, XCircle, Clock, Check, Pencil, Gavel, Save, X, Ban, Folder, Info, Activity, Trash2, Lock } from 'lucide-react';
import { Slip, SlipStatus, Leg, LegStatus, Currency, CURRENCY_SYMBOLS, formatMarketName } from '../types';

export const cleanNotes = (notes: any): string => {
  if (!notes || typeof notes !== 'string') return '';
  let cleaned = notes;
  
  // Clean variations of "the status is pending per run 2" or "the status is pending per rule 2"
  cleaned = cleaned.replace(/the status is pending per rule(s)? \d+/gi, '');
  cleaned = cleaned.replace(/the status is pending per run(s)? \d+/gi, '');
  cleaned = cleaned.replace(/status is pending per rule(s)? \d+/gi, '');
  cleaned = cleaned.replace(/status is pending per run(s)? \d+/gi, '');
  cleaned = cleaned.replace(/the status is pending/gi, '');
  cleaned = cleaned.replace(/status is pending/gi, '');
  
  // Clean leftover prefix/suffix characters & double spaces
  cleaned = cleaned.replace(/\s+/g, ' ');
  cleaned = cleaned.replace(/^\s*[\s,.-]+\s*/, '');
  cleaned = cleaned.replace(/\s*[\s,.-]+\s*$/, '');
  
  return cleaned.trim();
};

interface SlipListProps {
  slips: Slip[];
  onUpdateSlip: (updatedSlip: Slip) => void;
  onEditSlip?: (slip: Slip) => void;
  onDeleteSlip?: (slipId: string) => void;
  currency: Currency;
}

export const SlipList: React.FC<SlipListProps> = ({ slips, onUpdateSlip, onEditSlip, onDeleteSlip, currency }) => {
  const symbol = CURRENCY_SYMBOLS[currency];

  if (slips.length === 0) {
    return (
      <div className="text-center py-20 bg-surface rounded-xl border border-borderBase">
        <div className="inline-block p-4 rounded-full bg-inputBg mb-4"><Trophy className="text-textMuted" size={32} /></div>
        <h3 className="text-lg font-medium text-textMain">No bets found</h3>
        <p className="text-textMuted">Create a new bet slip to get started.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {slips.map(slip => (
        <SlipCard key={slip.id} slip={slip} onUpdate={onUpdateSlip} onEdit={onEditSlip} onDelete={onDeleteSlip} symbol={symbol} />
      ))}
    </div>
  );
};

interface SlipCardProps {
  slip: Slip;
  onUpdate: (slip: Slip) => void;
  onEdit?: (slip: Slip) => void;
  onDelete?: (slipId: string) => void;
  symbol: string;
}

const SlipCard: React.FC<SlipCardProps> = ({ slip, onUpdate, onEdit, onDelete, symbol }) => {
  const [expanded, setExpanded] = useState(false);
  const [isSettling, setIsSettling] = useState(false);
  const [editedLegs, setEditedLegs] = useState<Leg[]>([]);

  const getStatusColor = (status: SlipStatus | LegStatus) => {
    switch (status) {
      case 'WON': return 'text-success bg-success/10 border-success/20';
      case 'LOST': return 'text-danger bg-danger/10 border-danger/20';
      case 'VOID': return 'text-warning bg-warning/10 border-warning/20';
      default: return 'text-textMuted bg-inputBg border-borderBase';
    }
  };

  const getStatusIcon = (status: SlipStatus | LegStatus) => {
    switch (status) {
      case 'WON': return <Check size={16} />;
      case 'LOST': return <XCircle size={16} />;
      case 'PENDING': return <Clock size={16} />;
      case 'VOID': return <Ban size={16} />;
      default: return null;
    }
  };

  const calculateSlipStatus = (legs: Leg[]): SlipStatus => {
    if (legs.some(l => l.status === LegStatus.LOST)) return SlipStatus.LOST;
    if (legs.some(l => l.status === LegStatus.PENDING)) return SlipStatus.PENDING;
    if (legs.every(l => l.status === LegStatus.VOID)) return SlipStatus.VOID;
    return SlipStatus.WON;
  };

  const startSettling = (e: React.MouseEvent) => { e.stopPropagation(); setEditedLegs([...slip.legs]); setIsSettling(true); setExpanded(true); };
  const cancelSettling = (e: React.MouseEvent) => { e.stopPropagation(); setIsSettling(false); };
  const saveSettlement = (e: React.MouseEvent) => { e.stopPropagation(); const newStatus = calculateSlipStatus(editedLegs); onUpdate({ ...slip, legs: editedLegs, status: newStatus }); setIsSettling(false); };

  const updateLegStatus = (legId: string, status: LegStatus) => {
    setEditedLegs(prev => prev.map(l => l.id === legId ? { ...l, status } : l));
  };
  const updateLegScore = (legId: string, score: string) => setEditedLegs(prev => prev.map(l => l.id === legId ? { ...l, resultScore: score } : l));

  const statusTextColor = (status: SlipStatus | LegStatus) => {
    switch (status) {
      case 'WON': return 'text-success';
      case 'LOST': return 'text-danger';
      case 'VOID': return 'text-warning';
      default: return 'text-textMuted';
    }
  };

  return (
    <div className="bg-surface rounded-xl border border-borderBase overflow-hidden transition-colors">
      {/* Header Band: Title & Meta with clear room for expand toggle */}
      <div
        className="px-4 py-3.5 sm:px-5 sm:py-4 flex items-center justify-between gap-3 cursor-pointer hover:bg-inputBg/50 transition-colors"
        onClick={() => !isSettling && setExpanded(!expanded)}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className={`w-9 h-9 rounded-lg flex items-center justify-center border shrink-0 ${getStatusColor(slip.status)}`}>
            {getStatusIcon(slip.status)}
          </div>
          <div className="min-w-0">
            <h4 className="font-semibold text-textMain text-sm sm:text-base leading-snug truncate">
              {slip.legs.length} Match Accumulator
            </h4>
            <div className="flex items-center gap-1.5 text-xs text-textMuted mt-0.5 truncate">
              <span className={`font-medium ${statusTextColor(slip.status)}`}>
                {slip.status.charAt(0) + slip.status.slice(1).toLowerCase()}
              </span>
              {slip.folder && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{slip.folder}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums shrink-0">
                {new Date(slip.createdAt).toLocaleDateString()}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {slip.status !== SlipStatus.PENDING && !isSettling && (
            <Lock size={13} className="text-textMuted" aria-label="Settled and locked" />
          )}
          <span className="p-1 text-textMuted">
            {expanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
          </span>
        </div>
      </div>

      {/* Metrics Band: Scannable Stake / Odds / Return */}
      <div
        className="grid grid-cols-3 divide-x divide-borderBase border-t border-borderBase bg-inputBg/30 cursor-pointer hover:bg-inputBg/50 transition-colors"
        onClick={() => !isSettling && setExpanded(!expanded)}
      >
        <div className="px-4 py-2.5 sm:px-5">
          <div className="text-[11px] text-textMuted">Stake</div>
          <div className="font-mono font-semibold text-xs sm:text-sm text-textMain tabular-nums mt-0.5">
            {symbol}{slip.stake.toFixed(2)}
          </div>
        </div>
        <div className="px-4 py-2.5 sm:px-5">
          <div className="text-[11px] text-textMuted">Odds</div>
          <div className="font-mono font-semibold text-xs sm:text-sm text-textMain tabular-nums mt-0.5">
            {Number(slip.odds).toFixed(2)}
          </div>
        </div>
        <div className="px-4 py-2.5 sm:px-5 text-right">
          <div className="text-[11px] text-textMuted">
            {slip.status === SlipStatus.WON ? 'Returned' : 'Potential'}
          </div>
          <div className={`font-mono font-semibold text-xs sm:text-sm tabular-nums mt-0.5 ${slip.status === SlipStatus.WON ? 'text-success' : slip.status === SlipStatus.LOST ? 'text-textMuted line-through' : 'text-primary'}`}>
            {symbol}{slip.potentialReturn.toFixed(2)}
          </div>
        </div>
      </div>

      {/* Expanded Legs */}
      {expanded && (
        <div className="border-t border-borderBase bg-inputBg/20 divide-y divide-borderBase">
          {(isSettling ? editedLegs : slip.legs).map((leg, idx) => {
            const scoreStr = typeof leg.resultScore === 'string' ? leg.resultScore : (leg.resultScore ? String(leg.resultScore) : '');
            const isLive = Boolean(scoreStr && !scoreStr.includes('FT') && !scoreStr.includes('PPD'));
            return (
              <div key={leg.id} className="px-4 py-3 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-3">
                    <h5 className="text-textMain text-sm font-semibold truncate">
                      <span className="text-textMuted font-mono text-xs font-normal mr-1.5">{idx + 1}.</span>
                      {leg.matchName}
                    </h5>
                    {!isSettling && (
                      <span className="text-[11px] text-textMuted font-mono tabular-nums shrink-0">{leg.date}</span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 mt-1 flex-wrap text-xs">
                    {leg.league && (
                      <>
                        <span className="text-textMuted">{leg.league}</span>
                        <span className="text-textMuted" aria-hidden="true">·</span>
                      </>
                    )}
                    <span className="text-textMuted">
                      {leg.type === 'CUSTOM' && leg.customMarket ? leg.customMarket : formatMarketName(leg.type)}
                    </span>
                    <span className="text-textMuted" aria-hidden="true">·</span>
                    <span className="text-primary font-semibold">{leg.selection}</span>
                    {typeof leg.odds === 'number' && leg.odds >= 1 && (
                      <span className="font-mono text-textMuted tabular-nums">@{leg.odds.toFixed(2)}</span>
                    )}
                  </div>
                  {isSettling ? (
                    <div className="mt-2.5">
                      <label className="text-[11px] text-textMuted mb-1 block">Result / score</label>
                      <input
                        type="text"
                        value={leg.resultScore || ''}
                        onChange={(e) => updateLegScore(leg.id, e.target.value)}
                        placeholder="e.g. 2-1 FT"
                        className="w-full sm:w-48 bg-surface border border-borderBase rounded-md px-2.5 py-1.5 text-xs text-textMain focus:outline-none focus:border-primary"
                      />
                    </div>
                  ) : (
                    (scoreStr || cleanNotes(leg.notes)) && (
                      <div className="flex flex-col gap-1 mt-1.5">
                        {scoreStr && (
                          <div className="flex items-center gap-1.5 text-xs font-mono tabular-nums">
                            {isLive && <Activity size={11} className="text-warning" />}
                            <span className={`font-semibold ${isLive ? 'text-warning' : 'text-textMain'}`}>
                              {scoreStr}
                            </span>
                          </div>
                        )}
                        {cleanNotes(leg.notes) && (
                          <div className="text-[11px] text-textMuted flex items-center gap-1">
                            <Info size={10} className="text-primary shrink-0" />
                            <span>{cleanNotes(leg.notes)}</span>
                          </div>
                        )}
                      </div>
                    )
                  )}
                </div>

                <div className="shrink-0">
                  {isSettling ? (
                    <div className="inline-flex gap-1 bg-surface p-1 rounded-lg border border-borderBase">
                      <button type="button" onClick={() => updateLegStatus(leg.id, LegStatus.WON)} className={`p-2 rounded-md transition-colors ${leg.status === LegStatus.WON ? 'bg-success text-white' : 'text-textMuted hover:text-textMain'}`} title="Won"><Check size={14} /></button>
                      <button type="button" onClick={() => updateLegStatus(leg.id, LegStatus.LOST)} className={`p-2 rounded-md transition-colors ${leg.status === LegStatus.LOST ? 'bg-danger text-white' : 'text-textMuted hover:text-textMain'}`} title="Lost"><XCircle size={14} /></button>
                      <button type="button" onClick={() => updateLegStatus(leg.id, LegStatus.VOID)} className={`p-2 rounded-md transition-colors ${leg.status === LegStatus.VOID ? 'bg-warning text-white' : 'text-textMuted hover:text-textMain'}`} title="Void"><Ban size={14} /></button>
                      <button
                        type="button"
                        onClick={() => updateLegStatus(leg.id, LegStatus.PENDING)}
                        className={`p-2 rounded-md transition-colors ${leg.status === LegStatus.PENDING ? 'bg-inputBg text-textMain' : 'text-textMuted hover:text-textMain'}`}
                        title="Pending"
                      >
                        <Clock size={14} />
                      </button>
                    </div>
                  ) : (
                    <span className={`text-xs font-semibold font-mono ${statusTextColor(leg.status)}`}>
                      {leg.status}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Action Footer Band: Clean spacing for controls */}
      <div className="px-4 py-2 sm:px-5 border-t border-borderBase flex items-center justify-between gap-2 bg-surface">
        {isSettling ? (
          <>
            <span className="text-xs text-textMuted">Tap status for each leg</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={cancelSettling}
                className="px-3 py-1.5 rounded-md text-xs font-medium text-textMuted hover:text-textMain transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveSettlement}
                className="px-3.5 py-1.5 rounded-md bg-primary hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <Save size={13} /> Save
              </button>
            </div>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={startSettling}
              className="py-1.5 px-2 -ml-2 rounded-md text-xs font-medium text-textMuted hover:text-primary hover:bg-primary/10 inline-flex items-center gap-1.5 transition-colors"
              title={slip.status === SlipStatus.PENDING ? 'Manual Settle' : 'Manual Settle (Override)'}
            >
              <Gavel size={13} />
              <span>{slip.status === SlipStatus.PENDING ? 'Settle' : 'Override'}</span>
            </button>

            <div className="flex items-center gap-1 -mr-2">
              {slip.status === SlipStatus.PENDING && onEdit && (
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); onEdit(slip); }}
                  className="py-1.5 px-2.5 rounded-md text-xs font-medium text-textMuted hover:text-textMain hover:bg-inputBg inline-flex items-center gap-1.5 transition-colors"
                  title="Edit Slip"
                >
                  <Pencil size={13} />
                  <span>Edit</span>
                </button>
              )}
              {onDelete && (
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); onDelete(slip.id); }}
                  className="py-1.5 px-2.5 rounded-md text-xs font-medium text-textMuted hover:text-danger hover:bg-danger/10 inline-flex items-center gap-1.5 transition-colors"
                  title="Delete Slip"
                >
                  <Trash2 size={13} />
                  <span className="hidden sm:inline">Delete</span>
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
