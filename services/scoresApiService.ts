import { MatchResult, doesFixtureMatchResult } from './matchGrader';

export type ApiMatchDraft = Omit<MatchResult, 'enteredBy' | 'updatedAtMs' | 'published'>;

export interface PreloadedFixture {
  id: string; // Exact official ID e.g. "fd_521942"
  matchName: string;
  homeTeam: string;
  awayTeam: string;
  date: string; // YYYY-MM-DD
  kickoffIso: string;
  compCode?: string;
  league?: string;
  status: string; // SCHEDULED | TIMED | IN_PLAY | PAUSED
  homeGoals?: number;
  awayGoals?: number;
}

export interface LeagueInfo {
  code: string;
  name: string;
}

export interface FetchScoresResponse {
  mode?: 'results' | 'fixtures' | 'all';
  matches: ApiMatchDraft[];
  results?: ApiMatchDraft[];
  fixtures?: PreloadedFixture[];
  count: number;
  fixtureCount?: number;
  resultCount?: number;
  leagues?: LeagueInfo[];
  range: { dateFrom: string; dateTo: string };
  fetchedAt: string;
  source: string;
}

export const SUPPORTED_LEAGUES: LeagueInfo[] = [
  { code: 'PL', name: 'Premier League' },
  { code: 'CL', name: 'Champions League' },
  { code: 'PD', name: 'La Liga' },
  { code: 'BL1', name: 'Bundesliga' },
  { code: 'SA', name: 'Serie A' },
  { code: 'FL1', name: 'Ligue 1' },
  { code: 'ELC', name: 'Championship' },
  { code: 'DED', name: 'Eredivisie' },
  { code: 'PPL', name: 'Primeira Liga' },
  { code: 'BSA', name: 'Brasileirão' },
  { code: 'EC', name: 'Euros' },
  { code: 'WC', name: 'World Cup' },
];

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const FIXTURES_CACHE_KEY = 'smartbet_preloaded_fixtures_v1';
const FIXTURES_CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes
const AUTO_CHECK_KEY = 'smartbet_last_auto_score_check_v1';
export const AUTO_CHECK_COOLDOWN_MS = 15 * 60 * 1000; // 15 minutes

const toIsoDate = (ms: number): string => new Date(ms).toISOString().split('T')[0];

/**
 * Compute a compact date range (max 10 inclusive calendar days per football-data.org API rules)
 * covering pending fixtures, falling back to the last 5 days.
 */
export function computeScoreFetchRange(fixtureDates: string[]): {
  dateFrom: string;
  dateTo: string;
} {
  return computeScoreFetchRanges(fixtureDates)[0];
}

/**
 * Compute up to 3 compact 10-day inclusive windows covering all due pending fixtures
 * (newest window first) so older unsettled matches don't get cut off.
 */
export function computeScoreFetchRanges(
  fixtureDates: string[],
  maxWindows = 3
): Array<{ dateFrom: string; dateTo: string }> {
  const nowMs = Date.now();
  const maxAllowedMs = nowMs + 86400 * 1000;
  const validMs = fixtureDates
    .filter((d) => DATE_RE.test(d))
    .map((d) => Date.parse(`${d}T00:00:00Z`))
    .filter((t) => !Number.isNaN(t) && t <= maxAllowedMs)
    .sort((a, b) => b - a);

  if (validMs.length === 0) {
    return [
      {
        dateFrom: toIsoDate(nowMs - 5 * 86400 * 1000),
        dateTo: toIsoDate(nowMs),
      },
    ];
  }

  const maxSpanMs = 9 * 86400 * 1000; // 10 calendar days inclusive
  const ranges: Array<{ dateFrom: string; dateTo: string }> = [];

  for (const t of validMs) {
    const last = ranges[ranges.length - 1];
    if (last) {
      const lastFromMs = Date.parse(`${last.dateFrom}T00:00:00Z`);
      const lastToMs = Date.parse(`${last.dateTo}T00:00:00Z`);
      if (t >= lastFromMs && t <= lastToMs) continue;
      if (lastToMs - (t - 86400 * 1000) <= maxSpanMs) {
        last.dateFrom = toIsoDate(t - 86400 * 1000);
        continue;
      }
    }
    if (ranges.length >= maxWindows) break;
    const toMs = Math.min(t + 86400 * 1000, maxAllowedMs);
    const fromMs = Math.max(t - 86400 * 1000, toMs - maxSpanMs);
    ranges.push({
      dateFrom: toIsoDate(fromMs),
      dateTo: toIsoDate(toMs),
    });
  }

  return ranges;
}

/**
 * Calls the server-side Cloudflare Worker route (/api/fetch-scores) so the
 * FOOTBALL_DATA_API_KEY stays private and never hits the browser bundle.
 */
export async function fetchOfficialScoresFromApi(params?: {
  mode?: 'results' | 'fixtures' | 'all';
  dateFrom?: string;
  dateTo?: string;
  competitions?: string;
  refresh?: boolean;
}): Promise<FetchScoresResponse> {
  const qs = new URLSearchParams();
  if (params?.mode) {
    qs.set('mode', params.mode);
  }
  if (params?.dateFrom && DATE_RE.test(params.dateFrom)) {
    qs.set('dateFrom', params.dateFrom);
  }
  if (params?.dateTo && DATE_RE.test(params.dateTo)) {
    qs.set('dateTo', params.dateTo);
  }
  if (params?.competitions) {
    qs.set('competitions', params.competitions);
  }
  if (params?.refresh) {
    qs.set('refresh', '1');
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : '';

  const endpoints = [`/api/fetch-scores${suffix}`];
  let lastError = 'Could not reach the score fetcher.';

  for (const url of endpoints) {
    try {
      const res = await fetch(url, { method: 'GET' });
      const contentType = res.headers.get('content-type') || '';

      // If Vite SPA fallback returned index.html (e.g., local preview without Worker API route)
      if (contentType.includes('text/html')) {
        lastError =
          'Auto-Fetch runs on your live Cloudflare site after setting FOOTBALL_DATA_API_KEY under Settings → Runtime variables and secrets. You can still use manual Admin Score Entry right here.';
        continue;
      }

      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error || `Score fetch failed (status ${res.status}).`);
      }

      if (!data || !Array.isArray(data.matches)) {
        throw new Error('Unexpected response from score service.');
      }

      return data as FetchScoresResponse;
    } catch (err: any) {
      if (err?.message && !err.message.includes('Failed to fetch')) {
        throw err;
      }
      lastError = err?.message || lastError;
    }
  }

  throw new Error(lastError);
}

/**
 * Load cached upcoming fixtures (30-min localStorage TTL) or refresh from football-data.org.
 */
export function getCachedPreloadedFixtures(): {
  fixtures: PreloadedFixture[];
  fetchedAt: number;
  isStale: boolean;
} {
  try {
    const raw = localStorage.getItem(FIXTURES_CACHE_KEY);
    if (!raw) return { fixtures: [], fetchedAt: 0, isStale: true };
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed?.fixtures)) return { fixtures: [], fetchedAt: 0, isStale: true };
    const fetchedAt = Number(parsed.fetchedAt) || 0;
    const isStale = Date.now() - fetchedAt > FIXTURES_CACHE_TTL_MS;
    return { fixtures: parsed.fixtures as PreloadedFixture[], fetchedAt, isStale };
  } catch {
    return { fixtures: [], fetchedAt: 0, isStale: true };
  }
}

export async function loadUpcomingFixtures(forceRefresh = false): Promise<{
  fixtures: PreloadedFixture[];
  fetchedAt: number;
  fromCache: boolean;
}> {
  const cached = getCachedPreloadedFixtures();
  if (!forceRefresh && cached.fixtures.length > 0 && !cached.isStale) {
    return { fixtures: cached.fixtures, fetchedAt: cached.fetchedAt, fromCache: true };
  }

  const nowMs = Date.now();
  const res = await fetchOfficialScoresFromApi({
    mode: 'fixtures',
    dateFrom: toIsoDate(nowMs),
    dateTo: toIsoDate(nowMs + 9 * 86400 * 1000),
  });

  const fixtures = Array.isArray(res.fixtures)
    ? res.fixtures
    : (res.matches as unknown as PreloadedFixture[]);

  const fetchedAt = Date.now();
  try {
    localStorage.setItem(
      FIXTURES_CACHE_KEY,
      JSON.stringify({ fixtures, fetchedAt })
    );
  } catch {
    // Ignore storage quota errors
  }

  return { fixtures, fetchedAt, fromCache: false };
}

export function shouldRunAutoScoreCheck(): boolean {
  try {
    const last = Number(localStorage.getItem(AUTO_CHECK_KEY) || '0');
    return Date.now() - last > AUTO_CHECK_COOLDOWN_MS;
  } catch {
    return true;
  }
}

export function markAutoScoreCheckDone(): void {
  try {
    localStorage.setItem(AUTO_CHECK_KEY, String(Date.now()));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Filter fetched football-data.org results to those matching any given pending fixtures.
 * Matches by exact official fixtureId first, falling back to team-name + date matching.
 */
export function matchApiResultsToFixtures(
  apiMatches: ApiMatchDraft[],
  fixtures: Array<{ fixtureId?: string; matchName: string; date: string }>
): ApiMatchDraft[] {
  const matched: ApiMatchDraft[] = [];
  const seen = new Set<string>();

  for (const candidate of apiMatches) {
    const asMatchResult: MatchResult = {
      ...candidate,
      published: true,
      enteredBy: 'football-data.org',
    };
    const hitsFixture = fixtures.some((f) => {
      if (f.fixtureId && candidate.id && f.fixtureId === candidate.id) {
        return true;
      }
      if (f.fixtureId && candidate.fixtureId && f.fixtureId === candidate.fixtureId) {
        return true;
      }
      return doesFixtureMatchResult(f.matchName, f.date, asMatchResult);
    });
    if (hitsFixture && !seen.has(candidate.id)) {
      seen.add(candidate.id);
      matched.push(candidate);
    }
  }

  return matched;
}
