import React, { useMemo, useState } from 'react';
import {
  ClipboardCheck,
  X,
  CheckCircle2,
  Trash2,
  Edit2,
  ChevronDown,
  ChevronUp,
  Save,
  Ban,
} from 'lucide-react';
import { Slip, SlipStatus, LegStatus, VersusBet, VersusBetStatus } from '../types';
import {
  MatchResult,
  buildMatchResultId,
  formatScoreLabel,
  parseFixtureName,
} from '../services/matchGrader';

interface AdminScoreModalProps {
  isOpen: boolean;
  onClose: () => void;
  slips: Slip[];
  versusBets: VersusBet[];
  results: MatchResult[];
  onPublishResult: (
    result: Omit<MatchResult, 'enteredBy' | 'updatedAtMs'>,
    existsAlready: boolean
  ) => Promise<{ soloGraded: number; versusGraded: number }>;
  onDeleteResult: (matchId: string) => Promise<void>;
}

interface PendingFixtureSuggestion {
  key: string;
  matchName: string;
  league: string;
  date: string;
  count: number;
}

export const AdminScoreModal: React.FC<AdminScoreModalProps> = ({
  isOpen,
  onClose,
  slips,
  versusBets,
  results,
  onPublishResult,
  onDeleteResult,
}) => {
  const today = new Date().toISOString().split('T')[0];

  const [editingId, setEditingId] = useState<string | null>(null);
  const [matchName, setMatchName] = useState('');
  const [homeTeam, setHomeTeam] = useState('');
  const [awayTeam, setAwayTeam] = useState('');
  const [league, setLeague] = useState('');
  const [date, setDate] = useState(today);
  const [status, setStatus] = useState<'FT' | 'VOID'>('FT');
  const [homeGoals, setHomeGoals] = useState('0');
  const [awayGoals, setAwayGoals] = useState('0');

  const [showAdvanced, setShowAdvanced] = useState(false);
  const [htHome, setHtHome] = useState('');
  const [htAway, setHtAway] = useState('');
  const [homeCorners, setHomeCorners] = useState('');
  const [awayCorners, setAwayCorners] = useState('');
  const [homeCards, setHomeCards] = useState('');
  const [awayCards, setAwayCards] = useState('');
  const [redCard, setRedCard] = useState<'UNSET' | 'YES' | 'NO'>('UNSET');
  const [firstScorer, setFirstScorer] = useState<'' | 'HOME' | 'AWAY' | 'NONE'>('');
  const [notes, setNotes] = useState('');

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pendingFixtures = useMemo<PendingFixtureSuggestion[]>(() => {
    const map = new Map<string, PendingFixtureSuggestion>();
    const add = (mName: string, lg: string | undefined, dt: string) => {
      if (!mName.trim()) return;
      const key = `${dt}|${mName.trim().toLowerCase()}`;
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(key, {
          key,
          matchName: mName.trim(),
          league: lg || '',
          date: dt || today,
          count: 1,
        });
      }
    };

    slips
      .filter((s) => s.status === SlipStatus.PENDING)
      .forEach((s) =>
        s.legs
          .filter((l) => l.status === LegStatus.PENDING)
          .forEach((l) => add(l.matchName, l.league, l.date))
      );

    versusBets
      .filter((b) => b.status === VersusBetStatus.PENDING)
      .forEach((b) => add(b.matchName, b.league, b.date));

    return Array.from(map.values()).sort((a, b) => b.count - a.count || a.date.localeCompare(b.date));
  }, [slips, versusBets, today]);

  if (!isOpen) return null;

  const resetForm = () => {
    setEditingId(null);
    setMatchName('');
    setHomeTeam('');
    setAwayTeam('');
    setLeague('');
    setDate(today);
    setStatus('FT');
    setHomeGoals('0');
    setAwayGoals('0');
    setHtHome('');
    setHtAway('');
    setHomeCorners('');
    setAwayCorners('');
    setHomeCards('');
    setAwayCards('');
    setRedCard('UNSET');
    setFirstScorer('');
    setNotes('');
  };

  const fillFromFixture = (f: PendingFixtureSuggestion) => {
    const parsed = parseFixtureName(f.matchName);
    setEditingId(null);
    setMatchName(f.matchName);
    setHomeTeam(parsed.home);
    setAwayTeam(parsed.away);
    setLeague(f.league);
    setDate(f.date);
    setStatus('FT');
    setError(null);
    setFeedback(null);
  };

  const loadForEdit = (res: MatchResult) => {
    setEditingId(res.id);
    setMatchName(res.matchName);
    setHomeTeam(res.homeTeam);
    setAwayTeam(res.awayTeam);
    setLeague(res.league || '');
    setDate(res.date);
    setStatus(res.status);
    setHomeGoals(String(res.homeGoals));
    setAwayGoals(String(res.awayGoals));
    setHtHome(typeof res.htHomeGoals === 'number' ? String(res.htHomeGoals) : '');
    setHtAway(typeof res.htAwayGoals === 'number' ? String(res.htAwayGoals) : '');
    setHomeCorners(typeof res.homeCorners === 'number' ? String(res.homeCorners) : '');
    setAwayCorners(typeof res.awayCorners === 'number' ? String(res.awayCorners) : '');
    setHomeCards(typeof res.homeCards === 'number' ? String(res.homeCards) : '');
    setAwayCards(typeof res.awayCards === 'number' ? String(res.awayCards) : '');
    setRedCard(res.redCard === true ? 'YES' : res.redCard === false ? 'NO' : 'UNSET');
    setFirstScorer(res.firstTeamToScore || '');
    setNotes(res.notes || '');
    if (
      res.htHomeGoals !== undefined ||
      res.homeCorners !== undefined ||
      res.homeCards !== undefined ||
      res.redCard !== undefined ||
      res.firstTeamToScore
    ) {
      setShowAdvanced(true);
    }
    setError(null);
    setFeedback(null);
  };

  const handleMatchNameBlur = () => {
    if (matchName && (!homeTeam || !awayTeam)) {
      const parsed = parseFixtureName(matchName);
      if (!homeTeam && parsed.home) setHomeTeam(parsed.home);
      if (!awayTeam && parsed.away) setAwayTeam(parsed.away);
    }
  };

  const handleSubmit = async () => {
    setError(null);
    setFeedback(null);

    const parsed = parseFixtureName(matchName);
    const finalHome = (homeTeam || parsed.home).trim();
    const finalAway = (awayTeam || parsed.away).trim();
    const finalMatchName = (matchName || `${finalHome} vs ${finalAway}`).trim();

    if (!finalMatchName || !finalHome || !finalAway) {
      setError('Please enter the fixture name (or Home & Away team names).');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setError('Please select a valid match date.');
      return;
    }

    const hg = Math.max(0, parseInt(homeGoals, 10) || 0);
    const ag = Math.max(0, parseInt(awayGoals, 10) || 0);

    const id = editingId || buildMatchResultId(finalMatchName, date);
    const existsAlready = editingId !== null || results.some((r) => r.id === id);

    const payload: Omit<MatchResult, 'enteredBy' | 'updatedAtMs'> = {
      id,
      matchName: finalMatchName,
      homeTeam: finalHome,
      awayTeam: finalAway,
      league: league.trim() || undefined,
      date,
      status,
      homeGoals: status === 'VOID' ? 0 : hg,
      awayGoals: status === 'VOID' ? 0 : ag,
      published: true,
    };

    if (status === 'FT') {
      if (htHome !== '' && htAway !== '') {
        payload.htHomeGoals = Math.max(0, parseInt(htHome, 10) || 0);
        payload.htAwayGoals = Math.max(0, parseInt(htAway, 10) || 0);
      }
      if (homeCorners !== '' && awayCorners !== '') {
        payload.homeCorners = Math.max(0, parseInt(homeCorners, 10) || 0);
        payload.awayCorners = Math.max(0, parseInt(awayCorners, 10) || 0);
      }
      if (homeCards !== '' && awayCards !== '') {
        payload.homeCards = Math.max(0, parseInt(homeCards, 10) || 0);
        payload.awayCards = Math.max(0, parseInt(awayCards, 10) || 0);
      }
      if (redCard === 'YES') payload.redCard = true;
      else if (redCard === 'NO') payload.redCard = false;
      if (firstScorer) payload.firstTeamToScore = firstScorer;
    }
    if (notes.trim()) payload.notes = notes.trim();

    setBusy(true);
    try {
      const stats = await onPublishResult(payload, existsAlready);
      setFeedback(
        `Published ${finalMatchName} (${status === 'VOID' ? 'VOID' : `${hg}-${ag} FT`}). Automatically graded ${stats.soloGraded} solo leg${stats.soloGraded === 1 ? '' : 's'} & ${stats.versusGraded} versus pick${stats.versusGraded === 1 ? '' : 's'}.`
      );
      resetForm();
    } catch (e: any) {
      setError(e?.message || 'Could not save match result.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[110] bg-background/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
      <div className="bg-surface border border-orange-500/30 rounded-xl shadow-2xl w-full max-w-2xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="p-4 sm:p-5 border-b border-borderBase flex justify-between items-center bg-inputBg">
          <div>
            <h3 className="font-bold text-textMain flex items-center gap-2 text-lg">
              <ClipboardCheck size={20} className="text-orange-500" />
              Admin Score Entry
            </h3>
            <p className="text-xs text-textMuted mt-0.5">
              Enter a match result once — pure math automatically grades every matching Solo slip &amp; Versus duel (zero AI).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-textMuted hover:text-textMain p-1.5 rounded-lg hover:bg-surface"
          >
            <X size={20} />
          </button>
        </div>

        <div className="p-5 space-y-5 overflow-y-auto">
          {feedback && (
            <div className="p-3 rounded-lg bg-success/10 border border-success/30 text-success text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 size={16} className="shrink-0" />
              <span>{feedback}</span>
            </div>
          )}
          {error && (
            <div className="p-3 rounded-lg bg-danger/10 border border-danger/30 text-danger text-xs font-semibold">
              {error}
            </div>
          )}

          {/* Pending Fixtures Quick Fill */}
          {pendingFixtures.length > 0 && (
            <div className="space-y-2">
              <label className="text-[11px] font-bold uppercase text-textMuted tracking-wider">
                Click a Pending Fixture to Auto-Fill
              </label>
              <div className="flex flex-wrap gap-2">
                {pendingFixtures.slice(0, 8).map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => fillFromFixture(f)}
                    className="px-3 py-1.5 rounded-lg bg-background border border-borderBase hover:border-orange-500/50 text-xs text-textMain font-medium transition-colors"
                  >
                    {f.matchName}{' '}
                    <span className="text-textMuted font-mono">({f.date.slice(5)})</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Score Entry Form */}
          <div className="p-4 rounded-xl bg-background border border-borderBase space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-orange-500">
                {editingId ? 'Edit Published Result' : 'New Official Result'}
              </span>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-xs text-textMuted hover:text-textMain underline"
                >
                  Cancel edit
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-6 space-y-1">
                <label className="text-[11px] font-bold uppercase text-textMuted">Fixture Name</label>
                <input
                  type="text"
                  value={matchName}
                  onChange={(e) => setMatchName(e.target.value)}
                  onBlur={handleMatchNameBlur}
                  placeholder="e.g. Arsenal vs Chelsea"
                  className="w-full bg-inputBg border border-borderBase rounded-lg px-3 py-2 text-sm text-textMain focus:outline-none focus:border-orange-500"
                />
              </div>
              <div className="sm:col-span-3 space-y-1">
                <label className="text-[11px] font-bold uppercase text-textMuted">League</label>
                <input
                  type="text"
                  value={league}
                  onChange={(e) => setLeague(e.target.value)}
                  placeholder="e.g. EPL"
                  className="w-full bg-inputBg border border-borderBase rounded-lg px-3 py-2 text-sm text-textMain focus:outline-none focus:border-orange-500"
                />
              </div>
              <div className="sm:col-span-3 space-y-1">
                <label className="text-[11px] font-bold uppercase text-textMuted">Date</label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full bg-inputBg border border-borderBase rounded-lg px-3 py-2 text-sm text-textMain focus:outline-none focus:border-orange-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-4 space-y-1">
                <label className="text-[11px] font-bold uppercase text-textMuted">Home Team</label>
                <input
                  type="text"
                  value={homeTeam}
                  onChange={(e) => setHomeTeam(e.target.value)}
                  placeholder="Home"
                  className="w-full bg-inputBg border border-borderBase rounded-lg px-3 py-2 text-sm text-textMain focus:outline-none focus:border-orange-500"
                />
              </div>
              <div className="sm:col-span-2 space-y-1">
                <label className="text-[11px] font-bold uppercase text-textMuted">Home FT</label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  disabled={status === 'VOID'}
                  value={homeGoals}
                  onChange={(e) => setHomeGoals(e.target.value)}
                  className="w-full bg-inputBg border border-borderBase rounded-lg px-3 py-2 text-sm font-mono font-bold text-center text-textMain focus:outline-none focus:border-orange-500 disabled:opacity-40"
                />
              </div>
              <div className="sm:col-span-2 space-y-1">
                <label className="text-[11px] font-bold uppercase text-textMuted">Away FT</label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  disabled={status === 'VOID'}
                  value={awayGoals}
                  onChange={(e) => setAwayGoals(e.target.value)}
                  className="w-full bg-inputBg border border-borderBase rounded-lg px-3 py-2 text-sm font-mono font-bold text-center text-textMain focus:outline-none focus:border-orange-500 disabled:opacity-40"
                />
              </div>
              <div className="sm:col-span-4 space-y-1">
                <label className="text-[11px] font-bold uppercase text-textMuted">Away Team</label>
                <input
                  type="text"
                  value={awayTeam}
                  onChange={(e) => setAwayTeam(e.target.value)}
                  placeholder="Away"
                  className="w-full bg-inputBg border border-borderBase rounded-lg px-3 py-2 text-sm text-textMain focus:outline-none focus:border-orange-500"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setStatus('FT')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                    status === 'FT'
                      ? 'bg-success/15 border-success/40 text-success'
                      : 'bg-inputBg border-borderBase text-textMuted'
                  }`}
                >
                  Full Time (FT)
                </button>
                <button
                  type="button"
                  onClick={() => setStatus('VOID')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border flex items-center gap-1 transition-colors ${
                    status === 'VOID'
                      ? 'bg-warning/15 border-warning/40 text-warning'
                      : 'bg-inputBg border-borderBase text-textMuted'
                  }`}
                >
                  <Ban size={12} /> Postponed / Void
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowAdvanced(!showAdvanced)}
                className="text-xs font-bold text-textMuted hover:text-textMain flex items-center gap-1"
              >
                Optional Stats (HT, Corners, Cards)
                {showAdvanced ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>
            </div>

            {showAdvanced && status === 'FT' && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-borderBase/60">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase text-textMuted">HT Home</label>
                  <input type="number" min={0} value={htHome} onChange={(e) => setHtHome(e.target.value)} placeholder="—" className="w-full bg-inputBg border border-borderBase rounded px-2.5 py-1.5 text-sm font-mono text-textMain focus:outline-none focus:border-orange-500" />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase text-textMuted">HT Away</label>
                  <input type="number" min={0} value={htAway} onChange={(e) => setHtAway(e.target.value)} placeholder="—" className="w-full bg-inputBg border border-borderBase rounded px-2.5 py-1.5 text-sm font-mono text-textMain focus:outline-none focus:border-orange-500" />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase text-textMuted">Home Corners</label>
                  <input type="number" min={0} value={homeCorners} onChange={(e) => setHomeCorners(e.target.value)} placeholder="—" className="w-full bg-inputBg border border-borderBase rounded px-2.5 py-1.5 text-sm font-mono text-textMain focus:outline-none focus:border-orange-500" />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase text-textMuted">Away Corners</label>
                  <input type="number" min={0} value={awayCorners} onChange={(e) => setAwayCorners(e.target.value)} placeholder="—" className="w-full bg-inputBg border border-borderBase rounded px-2.5 py-1.5 text-sm font-mono text-textMain focus:outline-none focus:border-orange-500" />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase text-textMuted">Home Cards</label>
                  <input type="number" min={0} value={homeCards} onChange={(e) => setHomeCards(e.target.value)} placeholder="—" className="w-full bg-inputBg border border-borderBase rounded px-2.5 py-1.5 text-sm font-mono text-textMain focus:outline-none focus:border-orange-500" />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase text-textMuted">Away Cards</label>
                  <input type="number" min={0} value={awayCards} onChange={(e) => setAwayCards(e.target.value)} placeholder="—" className="w-full bg-inputBg border border-borderBase rounded px-2.5 py-1.5 text-sm font-mono text-textMain focus:outline-none focus:border-orange-500" />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase text-textMuted">Red Card?</label>
                  <select value={redCard} onChange={(e) => setRedCard(e.target.value as any)} className="w-full bg-inputBg border border-borderBase rounded px-2 py-1.5 text-xs text-textMain focus:outline-none focus:border-orange-500">
                    <option value="UNSET">Not set</option>
                    <option value="YES">Yes</option>
                    <option value="NO">No</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase text-textMuted">1st To Score</label>
                  <select value={firstScorer} onChange={(e) => setFirstScorer(e.target.value as any)} className="w-full bg-inputBg border border-borderBase rounded px-2 py-1.5 text-xs text-textMain focus:outline-none focus:border-orange-500">
                    <option value="">Not set</option>
                    <option value="HOME">Home</option>
                    <option value="AWAY">Away</option>
                    <option value="NONE">No Goal</option>
                  </select>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={handleSubmit}
                disabled={busy}
                className="px-5 py-2 rounded-lg bg-gradient-to-r from-red-600 to-orange-500 hover:from-red-500 hover:to-orange-400 text-white text-xs font-bold flex items-center gap-2 transition-all shadow-md shadow-red-600/20 disabled:opacity-50"
              >
                <Save size={14} />
                {busy ? 'Publishing...' : editingId ? 'Update & Re-Grade' : 'Publish & Grade All'}
              </button>
            </div>
          </div>

          {/* Published Results History */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-textMuted">
              Published Results ({results.length})
            </h4>
            {results.length === 0 ? (
              <p className="text-xs text-textMuted italic py-3 text-center bg-background rounded-lg border border-borderBase">
                No official results published yet.
              </p>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {results.map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-lg bg-background border border-borderBase"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-textMain truncate">{r.matchName}</span>
                        <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-inputBg border border-borderBase text-textMain">
                          {formatScoreLabel(r)}
                        </span>
                      </div>
                      <div className="text-[11px] text-textMuted mt-0.5">
                        {r.league ? `${r.league} · ` : ''}{r.date}
                        {typeof r.homeCorners === 'number' && typeof r.awayCorners === 'number'
                          ? ` · Corners ${r.homeCorners}-${r.awayCorners}`
                          : ''}
                        {typeof r.homeCards === 'number' && typeof r.awayCards === 'number'
                          ? ` · Cards ${r.homeCards}-${r.awayCards}`
                          : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => loadForEdit(r)}
                        className="p-1.5 rounded text-textMuted hover:text-orange-500 transition-colors"
                        title="Edit result"
                      >
                        <Edit2 size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteResult(r.id)}
                        className="p-1.5 rounded text-textMuted hover:text-danger transition-colors"
                        title="Delete result"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
