import { MatchResult, doesFixtureMatchResult } from './matchGrader';

export type ApiMatchDraft = Omit<MatchResult, 'enteredBy' | 'updatedAtMs' | 'published'>;

export interface FetchScoresResponse {
  matches: ApiMatchDraft[];
  count: number;
  range: { dateFrom: string; dateTo: string };
  fetchedAt: string;
  source: string;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const toIsoDate = (ms: number): string => new Date(ms).toISOString().split('T')[0];

/**
 * Compute a compact date range (max 10 days per football-data.org API rules)
 * covering pending fixtures, falling back to the last 5 days.
 */
export function computeScoreFetchRange(fixtureDates: string[]): {
  dateFrom: string;
  dateTo: string;
} {
  const nowMs = Date.now();
  const validMs = fixtureDates
    .filter((d) => DATE_RE.test(d))
    .map((d) => Date.parse(`${d}T00:00:00Z`))
    .filter((t) => !Number.isNaN(t) && t <= nowMs + 86400 * 1000);

  if (validMs.length === 0) {
    return {
      dateFrom: toIsoDate(nowMs - 5 * 86400 * 1000),
      dateTo: toIsoDate(nowMs),
    };
  }

  const maxSpanMs = 10 * 86400 * 1000;
  const maxDateMs = Math.min(Math.max(...validMs) + 86400 * 1000, nowMs + 86400 * 1000);
  const minDateMs = Math.max(Math.min(...validMs) - 86400 * 1000, maxDateMs - maxSpanMs);

  return {
    dateFrom: toIsoDate(minDateMs),
    dateTo: toIsoDate(maxDateMs),
  };
}

/**
 * Calls the server-side Netlify Function (/api/fetch-scores) so the
 * FOOTBALL_DATA_API_KEY stays private and never hits the browser bundle.
 */
export async function fetchOfficialScoresFromApi(params?: {
  dateFrom?: string;
  dateTo?: string;
  competitions?: string;
}): Promise<FetchScoresResponse> {
  const qs = new URLSearchParams();
  if (params?.dateFrom && DATE_RE.test(params.dateFrom)) {
    qs.set('dateFrom', params.dateFrom);
  }
  if (params?.dateTo && DATE_RE.test(params.dateTo)) {
    qs.set('dateTo', params.dateTo);
  }
  if (params?.competitions) {
    qs.set('competitions', params.competitions);
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : '';

  const endpoints = [`/api/fetch-scores${suffix}`, `/.netlify/functions/fetch-scores${suffix}`];
  let lastError = 'Could not reach the score fetcher.';

  for (const url of endpoints) {
    try {
      const res = await fetch(url, { method: 'GET' });
      const contentType = res.headers.get('content-type') || '';

      // If Vite SPA fallback returned index.html (e.g., local preview without Netlify Functions)
      if (contentType.includes('text/html')) {
        lastError =
          'Auto-Fetch runs through your Netlify Function, so it only works on your live Netlify site after setting FOOTBALL_DATA_API_KEY in Netlify Environment Variables. You can still use manual Admin Score Entry right here.';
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
        // Explicit server error message (e.g., missing API key, 429 rate limit)
        throw err;
      }
      lastError = err?.message || lastError;
    }
  }

  throw new Error(lastError);
}

/**
 * Filter fetched football-data.org results to those matching any given pending fixtures.
 */
export function matchApiResultsToFixtures(
  apiMatches: ApiMatchDraft[],
  fixtures: Array<{ matchName: string; date: string }>
): ApiMatchDraft[] {
  const matched: ApiMatchDraft[] = [];
  const seen = new Set<string>();

  for (const candidate of apiMatches) {
    const asMatchResult: MatchResult = {
      ...candidate,
      published: true,
      enteredBy: 'football-data.org',
    };
    const hitsFixture = fixtures.some((f) =>
      doesFixtureMatchResult(f.matchName, f.date, asMatchResult)
    );
    if (hitsFixture && !seen.has(candidate.id)) {
      seen.add(candidate.id);
      matched.push(candidate);
    }
  }

  return matched;
}
