/**
 * Cloudflare Pages Function: Fetch official football fixtures & scores
 * from football-data.org v4 (12 top competitions on free tier) using a
 * private server-side secret.
 *
 * Secret required in Cloudflare Pages:
 *   Settings -> Variables and Secrets -> FOOTBALL_DATA_API_KEY
 *
 * Endpoints:
 *   GET /api/fetch-scores?mode=results&dateFrom=YYYY-MM-DD&dateTo=YYYY-MM-DD
 *   GET /api/fetch-scores?mode=fixtures&dateFrom=YYYY-MM-DD&dateTo=YYYY-MM-DD
 *   GET /api/fetch-scores?mode=all&dateFrom=YYYY-MM-DD&dateTo=YYYY-MM-DD
 */

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const COMP_RE = /^[A-Z0-9,]{2,40}$/;

const LEAGUE_CODE_MAP = {
  PL: 'Premier League',
  PD: 'La Liga',
  BL1: 'Bundesliga',
  SA: 'Serie A',
  FL1: 'Ligue 1',
  CL: 'Champions League',
  DED: 'Eredivisie',
  ELC: 'Championship',
  PPL: 'Primeira Liga',
  BSA: 'Brasileirão',
  EC: 'Euros',
  WC: 'World Cup',
};

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

const buildJsonResponse = (status, body, cacheSeconds = 0) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      ...JSON_HEADERS,
      'Cache-Control':
        cacheSeconds > 0
          ? `public, max-age=${cacheSeconds}, s-maxage=${cacheSeconds}, stale-while-revalidate=${cacheSeconds * 2}`
          : 'no-store',
    },
  });

const toIsoDate = (dateObj) => dateObj.toISOString().split('T')[0];

const normalizeRange = (rawFrom, rawTo, mode) => {
  const now = new Date();
  let defaultFrom;
  let defaultTo;

  if (mode === 'fixtures') {
    defaultFrom = toIsoDate(now);
    defaultTo = toIsoDate(new Date(now.getTime() + 9 * 86400 * 1000));
  } else if (mode === 'all') {
    defaultFrom = toIsoDate(new Date(now.getTime() - 3 * 86400 * 1000));
    defaultTo = toIsoDate(new Date(now.getTime() + 6 * 86400 * 1000));
  } else {
    defaultFrom = toIsoDate(new Date(now.getTime() - 5 * 86400 * 1000));
    defaultTo = toIsoDate(now);
  }

  const dateFrom = rawFrom && DATE_RE.test(rawFrom) ? rawFrom : defaultFrom;
  const dateTo = rawTo && DATE_RE.test(rawTo) ? rawTo : defaultTo;

  const fromMs = Date.parse(`${dateFrom}T00:00:00Z`);
  const toMs = Date.parse(`${dateTo}T00:00:00Z`);
  if (Number.isNaN(fromMs) || Number.isNaN(toMs)) {
    return { dateFrom: defaultFrom, dateTo: defaultTo };
  }

  // Ensure dateFrom <= dateTo and max 10 inclusive calendar days (9-day diff for football-data.org v4)
  if (fromMs > toMs) {
    return { dateFrom: dateTo, dateTo: dateFrom };
  }
  const maxSpanMs = 9 * 86400 * 1000;
  if (toMs - fromMs > maxSpanMs) {
    return { dateFrom: toIsoDate(new Date(toMs - maxSpanMs)), dateTo };
  }
  return { dateFrom, dateTo };
};

const buildFallbackMatchId = (matchName, date) => {
  const safeName = String(matchName || 'match')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
  const safeDate = String(date || '').replace(/[^0-9-]/g, '').slice(0, 12);
  return `${safeDate}_${safeName || 'match'}`.slice(0, 120);
};

const buildOfficialMatchId = (rawMatch, matchName, matchDate) => {
  const numId = rawMatch?.id;
  if (typeof numId === 'number' && Number.isFinite(numId) && numId > 0) {
    return `fd_${Math.floor(numId)}`;
  }
  return buildFallbackMatchId(matchName, matchDate);
};

const extractTeamsAndLeague = (m, fallbackDate) => {
  const homeTeam = String(m.homeTeam?.shortName || m.homeTeam?.name || '').trim();
  const awayTeam = String(m.awayTeam?.shortName || m.awayTeam?.name || '').trim();
  const fullHomeName = String(m.homeTeam?.name || homeTeam).trim();
  const fullAwayName = String(m.awayTeam?.name || awayTeam).trim();
  const matchDate = String(m.utcDate || '').slice(0, 10) || fallbackDate;
  const compCode = String(m.competition?.code || '').toUpperCase();
  const league =
    LEAGUE_CODE_MAP[compCode] ||
    String(m.competition?.name || '').slice(0, 60) ||
    undefined;
  const matchName = `${homeTeam || fullHomeName} vs ${awayTeam || fullAwayName}`.slice(0, 100);
  const id = buildOfficialMatchId(m, matchName, matchDate);

  return {
    id,
    externalId: typeof m.id === 'number' ? m.id : undefined,
    matchName,
    homeTeam: (homeTeam || fullHomeName).slice(0, 60),
    awayTeam: (awayTeam || fullAwayName).slice(0, 60),
    date: matchDate,
    utcDate: String(m.utcDate || ''),
    compCode,
    league,
  };
};

const mapResultRecord = (m, fallbackDate) => {
  if (!m || !['FINISHED', 'AWARDED', 'POSTPONED', 'CANCELLED'].includes(m.status)) return null;
  const isVoid = m.status === 'POSTPONED' || m.status === 'CANCELLED';
  const base = extractTeamsAndLeague(m, fallbackDate);

  if (!base.homeTeam || !base.awayTeam) return null;

  const ftHome = m.score?.fullTime?.home;
  const ftAway = m.score?.fullTime?.away;
  const htHome = m.score?.halfTime?.home;
  const htAway = m.score?.halfTime?.away;

  if (!isVoid && (typeof ftHome !== 'number' || typeof ftAway !== 'number')) {
    return null;
  }

  const result = {
    id: base.id,
    fixtureId: base.id,
    matchName: base.matchName,
    homeTeam: base.homeTeam,
    awayTeam: base.awayTeam,
    date: base.date,
    status: isVoid ? 'VOID' : 'FT',
    homeGoals: isVoid ? 0 : Math.max(0, Math.min(50, ftHome)),
    awayGoals: isVoid ? 0 : Math.max(0, Math.min(50, ftAway)),
    notes: isVoid ? `Marked ${m.status.toLowerCase()} by football-data.org.` : undefined,
  };

  if (base.league) result.league = base.league;
  if (!isVoid && typeof htHome === 'number' && typeof htAway === 'number') {
    result.htHomeGoals = Math.max(0, Math.min(50, htHome));
    result.htAwayGoals = Math.max(0, Math.min(50, htAway));
  }
  return result;
};

const mapFixtureRecord = (m, fallbackDate) => {
  if (!m || !['SCHEDULED', 'TIMED', 'IN_PLAY', 'PAUSED'].includes(m.status)) return null;
  const base = extractTeamsAndLeague(m, fallbackDate);
  if (!base.homeTeam || !base.awayTeam) return null;

  const fixture = {
    id: base.id,
    matchName: base.matchName,
    homeTeam: base.homeTeam,
    awayTeam: base.awayTeam,
    date: base.date,
    kickoffIso: base.utcDate,
    compCode: base.compCode,
    status: m.status,
  };
  if (base.league) fixture.league = base.league;

  const liveHome = m.score?.fullTime?.home;
  const liveAway = m.score?.fullTime?.away;
  if (typeof liveHome === 'number' && typeof liveAway === 'number') {
    fixture.homeGoals = Math.max(0, Math.min(50, liveHome));
    fixture.awayGoals = Math.max(0, Math.min(50, liveAway));
  }
  return fixture;
};

export async function onRequest(context) {
  const { request, env, waitUntil } = context;

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: JSON_HEADERS });
  }

  if (request.method !== 'GET') {
    return buildJsonResponse(405, { error: 'Method not allowed.' });
  }

  const apiKey = String(env?.FOOTBALL_DATA_API_KEY || '').trim();
  if (!apiKey) {
    return buildJsonResponse(503, {
      code: 'MISSING_API_KEY',
      error:
        'FOOTBALL_DATA_API_KEY is not configured yet. Add your free football-data.org API key in Cloudflare -> Settings -> Runtime variables and secrets, then redeploy.',
    });
  }

  const reqUrl = new URL(request.url);
  const rawMode = String(reqUrl.searchParams.get('mode') || 'results').toLowerCase();
  const mode = rawMode === 'fixtures' || rawMode === 'all' ? rawMode : 'results';

  const { dateFrom, dateTo } = normalizeRange(
    reqUrl.searchParams.get('dateFrom'),
    reqUrl.searchParams.get('dateTo'),
    mode
  );
  const rawComps = (reqUrl.searchParams.get('competitions') || '').toUpperCase();
  const competitions = rawComps && COMP_RE.test(rawComps) ? rawComps : '';
  const bypassCache = reqUrl.searchParams.get('refresh') === '1';

  const cacheKeyUrl = new URL('/api/fetch-scores', reqUrl.origin);
  cacheKeyUrl.searchParams.set('mode', mode);
  cacheKeyUrl.searchParams.set('dateFrom', dateFrom);
  cacheKeyUrl.searchParams.set('dateTo', dateTo);
  if (competitions) cacheKeyUrl.searchParams.set('competitions', competitions);
  const cacheKey = new Request(cacheKeyUrl.toString(), { method: 'GET' });

  // Use Cloudflare edge cache to protect football-data.org's 10 req/min free cap
  const edgeCache = typeof caches !== 'undefined' && caches.default ? caches.default : null;
  if (edgeCache && !bypassCache) {
    try {
      const cached = await edgeCache.match(cacheKey);
      if (cached) return cached;
    } catch {
      // Ignore cache lookup errors and fetch fresh
    }
  }

  const apiUrl = new URL('https://api.football-data.org/v4/matches');
  apiUrl.searchParams.set('dateFrom', dateFrom);
  apiUrl.searchParams.set('dateTo', dateTo);
  if (competitions) {
    apiUrl.searchParams.set('competitions', competitions);
  }

  try {
    const res = await fetch(apiUrl.toString(), {
      method: 'GET',
      headers: {
        'X-Auth-Token': apiKey,
      },
    });

    if (res.status === 429) {
      return buildJsonResponse(429, {
        code: 'RATE_LIMITED',
        error: 'football-data.org free rate limit reached (10 requests/min). Wait a minute and try again.',
      });
    }

    if (res.status === 401 || res.status === 403) {
      return buildJsonResponse(res.status, {
        code: 'INVALID_API_KEY',
        error:
          'Your FOOTBALL_DATA_API_KEY was rejected by football-data.org. Double-check the secret in Cloudflare Worker settings.',
      });
    }

    if (!res.ok) {
      return buildJsonResponse(502, {
        code: 'UPSTREAM_ERROR',
        error: `football-data.org returned status ${res.status}. Try again shortly or use Admin Score Entry.`,
      });
    }

    const data = await res.json();
    const rawMatches = Array.isArray(data?.matches) ? data.matches : [];

    const results = rawMatches
      .map((m) => mapResultRecord(m, dateTo))
      .filter(Boolean);

    const fixtures = rawMatches
      .map((m) => mapFixtureRecord(m, dateFrom))
      .filter(Boolean)
      .sort((a, b) => a.kickoffIso.localeCompare(b.kickoffIso));

    const cacheSeconds = mode === 'fixtures' ? 1800 : 300;
    const leagues = Object.entries(LEAGUE_CODE_MAP).map(([code, name]) => ({ code, name }));

    const response = buildJsonResponse(
      200,
      {
        mode,
        matches: mode === 'fixtures' ? fixtures : results,
        results,
        fixtures,
        count: mode === 'fixtures' ? fixtures.length : results.length,
        fixtureCount: fixtures.length,
        resultCount: results.length,
        leagues,
        range: { dateFrom, dateTo },
        fetchedAt: new Date().toISOString(),
        source: 'football-data.org',
      },
      cacheSeconds
    );

    if (edgeCache && typeof waitUntil === 'function') {
      waitUntil(edgeCache.put(cacheKey, response.clone()).catch(() => {}));
    }

    return response;
  } catch {
    return buildJsonResponse(502, {
      code: 'NETWORK_ERROR',
      error: 'Could not reach football-data.org. Try again or use Admin Score Entry.',
    });
  }
}
