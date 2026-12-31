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
  CloudDownload,
  RefreshCw,
} from 'lucide-react';
import { BetType, Slip, LegStatus, VersusBet } from '../types';
import {
  MatchResult,
  buildMatchResultId,
  findAllMatchingResults,
  formatScoreLabel,
  parseFixtureName,
} from '../services/matchGrader';
import {
  ApiMatchDraft,
  computeScoreFetchRange,
  fetchOfficialScoresFromApi,
  matchApiResultsToFixtures,
} from '../services/scoresApiService';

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
  fixtureId?: string;
  matchName: string;
  league: string;
  date: string;
  count: number;
  needsCards: boolean;
  needsRedCard: boolean;
  needsCorners: boolean;
  needsHT: boolean;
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
  const [fixtureId, setFixtureId] = useState<string | undefined>(undefined);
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
  const [fetchingApi, setFetchingApi] = useState(false);
  const [apiMatched, setApiMatched] = useState<ApiMatchDraft[]>([]);
  const [apiFetchedCount, setApiFetchedCount] = useState<number | null>(null);

  const pendingFixtures = useMemo<PendingFixtureSuggestion[]>(() => {
    const map = new Map<string, PendingFixtureSuggestion>();
    const add = (
      mName: string,
      lg: string | undefined,
      dt: string,
      market: BetType,
      fxId?: string
    ) => {
      if (!mName.trim()) return;
      const key = fxId || `${dt}|${mName.trim().toLowerCase()}`;
      const needsCards = market === BetType.BOOKINGS || market === BetType.BOOKINGS_1X2;
      const needsRedCard = market === BetType.SENDING_OFF;
      const needsCorners =
        market === BetType.TOTAL_CORNERS ||
        market === BetType.CORNER_1X2 ||
        market === BetType.CORNER_HANDICAP;
      const needsHT =
        market === BetType.HALF_TIME_WINNER ||
        market === BetType.HALF_TIME_DOUBLE_CHANCE ||
        market === BetType.HALF_TIME_BTTS ||
        market === BetType.HALVES_BTTS ||
        market === BetType.WIN_EITHER_HALF;

      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
        if (!existing.fixtureId && fxId) existing.fixtureId = fxId;
        existing.needsCards = existing.needsCards || needsCards;
        existing.needsRedCard = existing.needsRedCard || needsRedCard;
        existing.needsCorners = existing.needsCorners || needsCorners;
        existing.needsHT = existing.needsHT || needsHT;
      } else {
        map.set(key, {
          key,
          fixtureId: fxId,
          matchName: mName.trim(),
          league: lg || '',
          date: dt || today,
          count: 1,
          needsCards,
          needsRedCard,
          needsCorners,
          needsHT,
        });
      }
    };

    // Include lost accumulators that still have pending Bookings/Cards/Corners legs
    slips.forEach((s) =>
      s.legs
        .filter((l) => l.status === LegStatus.PENDING)
        .forEach((l) => add(l.matchName, l.league, l.date, l.type, l.fixtureId))
    );

    versusBets.forEach((b) => {
      if (b.sideA.status === LegStatus.PENDING) {
        add(b.matchName, b.league, b.date, b.sideA.market, b.fixtureId);
      }
      if (b.sideB.status === LegStatus.PENDING) {
        add(b.matchName, b.league, b.date, b.sideB.market, b.fixtureId);
      }
    });

    return Array.from(map.values()).sort((a, b) => b.count - a.count || a.date.localeCompare(b.date));
  }, [slips, versusBets, today]);

  if (!isOpen) return null;

  const resetForm = () => {
    setEditingId(null);
    setFixtureId(undefined);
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
    const existingMatches = findAllMatchingResults(f.fixtureId, f.matchName, f.date, results);
    if (existingMatches.length > 0) {
      loadForEdit(existingMatches[0]);
      if (!existingMatches[0].fixtureId && f.fixtureId) {
        setFixtureId(f.fixtureId);
      }
      if (f.needsCards || f.needsRedCard || f.needsCorners || f.needsHT) {
        setShowAdvanced(true);
      }
      return;
    }

    const parsed = parseFixtureName(f.matchName);
    setEditingId(null);
    setFixtureId(f.fixtureId);
    setMatchName(f.matchName);
    setHomeTeam(parsed.home);
    setAwayTeam(parsed.away);
    setLeague(f.league);
    setDate(f.date);
    setStatus('FT');
    if (f.needsCards || f.needsRedCard || f.needsCorners || f.needsHT) {
      setShowAdvanced(true);
    }
    setError(null);
    setFeedback(null);
  };

  const loadForEdit = (res: MatchResult) => {
    setEditingId(res.id);
    setFixtureId(res.fixtureId || (res.id.startsWith('fd_') ? res.id : undefined));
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

  const handleFetchFromFootballData = async () => {
    setError(null);
    setFeedback(null);
    setFetchingApi(true);
    try {
      const range = computeScoreFetchRange(pendingFixtures.map((f) => f.date));
      const response = await fetchOfficialScoresFromApi(range);
      setApiFetchedCount(response.count);
      const matched = matchApiResultsToFixtures(response.matches, pendingFixtures);
      setApiMatched(matched);
      if (pendingFixtures.length === 0) {
        setFeedback(`Fetched ${response.count} finished match${response.count === 1 ? '' : 'es'} (${range.dateFrom} to ${range.dateTo}). No pending fixtures to match yet.`);
      } else if (matched.length === 0) {
        setFeedback(
          `Checked ${response.count} finished match${response.count === 1 ? '' : 'es'} (${range.dateFrom} to ${range.dateTo}) — none matched your pending fixtures yet. Games may still be live, or enter manually below.`
        );
      } else {
        setFeedback(
          `Found ${matched.length} matching finished result${matched.length === 1 ? '' : 's'} from football-data.org! Review below and publish all, or click "Edit" to add corners/cards.`
        );
      }
    } catch (e: any) {
      setError(e?.message || 'Could not fetch scores from football-data.org.');
    } finally {
      setFetchingApi(false);
    }
  };

  const fillFromApiDraft = (draft: ApiMatchDraft) => {
    const matchedExisting = findAllMatchingResults(
      draft.fixtureId || draft.id,
      draft.matchName,
      draft.date,
      results
    );
    const existing = results.find((r) => r.id === draft.id) || matchedExisting[0];
    setEditingId(existing ? existing.id : null);
    setFixtureId(draft.fixtureId || draft.id);
    setMatchName(draft.matchName);
    setHomeTeam(draft.homeTeam);
    setAwayTeam(draft.awayTeam);
    setLeague(draft.league || '');
    setDate(draft.date);
    setStatus(draft.status);
    setHomeGoals(String(draft.homeGoals));
    setAwayGoals(String(draft.awayGoals));
    setHtHome(
      typeof draft.htHomeGoals === 'number'
        ? String(draft.htHomeGoals)
        : typeof existing?.htHomeGoals === 'number'
          ? String(existing.htHomeGoals)
          : ''
    );
    setHtAway(
      typeof draft.htAwayGoals === 'number'
        ? String(draft.htAwayGoals)
        : typeof existing?.htAwayGoals === 'number'
          ? String(existing.htAwayGoals)
          : ''
    );
    setHomeCorners(typeof existing?.homeCorners === 'number' ? String(existing.homeCorners) : '');
    setAwayCorners(typeof existing?.awayCorners === 'number' ? String(existing.awayCorners) : '');
    setHomeCards(typeof existing?.homeCards === 'number' ? String(existing.homeCards) : '');
    setAwayCards(typeof existing?.awayCards === 'number' ? String(existing.awayCards) : '');
    setRedCard(existing?.redCard === true ? 'YES' : existing?.redCard === false ? 'NO' : 'UNSET');
    setFirstScorer(existing?.firstTeamToScore || '');
    setShowAdvanced(true);
    setNotes(existing?.notes || draft.notes || '');
    setError(null);
    setFeedback(null);
  };

  const handlePublishAllApiMatches = async () => {
    if (apiMatched.length === 0) return;
    setBusy(true);
    setError(null);
    setFeedback(null);
    let totalSolo = 0;
    let totalVersus = 0;
    let publishedCount = 0;
    try {
      for (const draft of apiMatched) {
        const existsAlready = results.some((r) => r.id === draft.id);
        const stats = await onPublishResult({ ...draft, published: true }, existsAlready);
        totalSolo += stats.soloGraded;
        totalVersus += stats.versusGraded;
        publishedCount += 1;
      }
      setFeedback(
        `Published ${publishedCount} official score${publishedCount === 1 ? '' : 's'}! Graded ${totalSolo} solo leg${totalSolo === 1 ? '' : 's'} & ${totalVersus} versus pick${totalVersus === 1 ? '' : 's'}.`
      );
      setApiMatched([]);
    } catch (e: any) {
      setError(e?.message || 'Failed to publish one or more fetched results.');
    } finally {
      setBusy(false);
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

    const matchedExisting = !editingId
      ? findAllMatchingResults(fixtureId, finalMatchName, date, results)[0]
      : undefined;
    const id = editingId || matchedExisting?.id || fixtureId || buildMatchResultId(finalMatchName, date);
    const existsAlready = editingId !== null || Boolean(matchedExisting) || results.some((r) => r.id === id);

    const payload: Omit<MatchResult, 'enteredBy' | 'updatedAtMs'> = {
      id,
      fixtureId: fixtureId || matchedExisting?.fixtureId || (id.startsWith('fd_') ? id : undefined),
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
      if (homeCorners !== '' || awayCorners !== '') {
        payload.homeCorners = Math.max(0, parseInt(homeCorners, 10) || 0);
        payload.awayCorners = Math.max(0, parseInt(awayCorners, 10) || 0);
      }
      if (homeCards !== '' || awayCards !== '') {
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
      const extras: string[] = [];
      if (typeof payload.homeCards === 'number' && typeof payload.awayCards === 'number') {
        extras.push(`Cards ${payload.homeCards}-${payload.awayCards}`);
      }
      if (typeof payload.redCard === 'boolean') {
        extras.push(payload.redCard ? 'Red card' : 'No red card');
      }
      if (typeof payload.homeCorners === 'number' && typeof payload.awayCorners === 'number') {
        extras.push(`Corners ${payload.homeCorners}-${payload.awayCorners}`);
      }
      const extraLabel = extras.length > 0 ? ` · ${extras.join(' · ')}` : '';
      setFeedback(
        `Published ${finalMatchName} (${status === 'VOID' ? 'VOID' : `${hg}-${ag} FT`}${extraLabel}). Graded ${stats.soloGraded} solo leg${stats.soloGraded === 1 ? '' : 's'} & ${stats.versusGraded} versus pick${stats.versusGraded === 1 ? '' : 's'}.`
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

          {/* Auto-Fetch from football-data.org */}
          <div className="p-4 rounded-xl bg-blue-500/5 border border-primary/25 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-primary flex items-center gap-1.5">
                  <CloudDownload size={15} />
                  Auto-Fetch Scores (football-data.org)
                </h4>
                <p className="text-[11px] text-textMuted mt-0.5">
                  Automatically pulls finished FT &amp; HT scores with zero AI. Use the manual form below as backup for corners, cards, or smaller leagues.
                </p>
              </div>
              <button
                type="button"
                onClick={handleFetchFromFootballData}
                disabled={fetchingApi || busy}
                className="px-4 py-2 rounded-lg bg-primary hover:bg-blue-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <RefreshCw size={13} className={fetchingApi ? 'animate-spin' : ''} />
                {fetchingApi ? 'Fetching...' : 'Fetch Latest Scores'}
              </button>
            </div>

            {apiMatched.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-borderBase/60">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[11px] font-bold text-textMain">
                    Matched Pending Fixtures ({apiMatched.length})
                    {apiFetchedCount !== null ? ` · from ${apiFetchedCount} finished games` : ''}
                  </span>
                  <button
                    type="button"
                    onClick={handlePublishAllApiMatches}
                    disabled={busy}
                    className="px-3 py-1.5 rounded-lg bg-success hover:bg-emerald-600 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <CheckCircle2 size={13} />
                    {busy ? 'Publishing...' : 'Publish & Grade All'}
                  </button>
                </div>
                <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                  {apiMatched.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-surface border border-borderBase text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-bold text-textMain">{m.matchName}</span>{' '}
                        <span className="font-mono font-bold text-success">
                          {m.status === 'VOID'
                            ? 'VOID'
                            : `${m.homeGoals}-${m.awayGoals} FT${
                                typeof m.htHomeGoals === 'number' && typeof m.htAwayGoals === 'number'
                                  ? ` (HT ${m.htHomeGoals}-${m.htAwayGoals})`
                                  : ''
                              }`}
                        </span>
                        <span className="text-textMuted ml-2">{m.date}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => fillFromApiDraft(m)}
                        className="text-[11px] font-bold text-orange-500 hover:underline shrink-0"
                        title="Load into manual form to add corners, cards, or edit before publishing"
                      >
                        Edit / Add Stats
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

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
                    {(f.needsCards || f.needsRedCard) && (
                      <span className="text-orange-500 ml-1.5 font-semibold text-[10px]">
                        {f.needsCards && f.needsRedCard ? 'Cards + Red' : f.needsRedCard ? 'Red card' : 'Cards'}
                      </span>
                    )}
                    {f.fixtureId && <span className="text-success ml-1.5 font-mono text-[10px]">● ID</span>}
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
                className="px-5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold flex items-center gap-2 transition-colors disabled:opacity-50"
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
                        {typeof r.redCard === 'boolean'
                          ? ` · ${r.redCard ? 'Red card' : 'No red card'}`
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
