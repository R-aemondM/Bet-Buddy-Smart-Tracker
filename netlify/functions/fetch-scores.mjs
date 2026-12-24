/**
 * Netlify Serverless Function: Fetch official finished football scores
 * from football-data.org v4 using a private server-side API key.
 *
 * Environment variable required on Netlify:
 *   FOOTBALL_DATA_API_KEY=<your free token from football-data.org>
 *
 * Endpoint:
 *   GET /api/fetch-scores?dateFrom=YYYY-MM-DD&dateTo=YYYY-MM-DD
 *   (or GET /.netlify/functions/fetch-scores?dateFrom=...&dateTo=...)
 */

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const COMP_RE = /^[A-Z0-9,]{2,40}$/;

const LEAGUE_CODE_MAP = {
  PL: 'EPL',
  PD: 'La Liga',
  BL1: 'Bundesliga',
  SA: 'Serie A',
  FL1: 'Ligue 1',
  CL: 'UCL',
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

const buildJsonResponse = (statusCode, body, cacheSeconds = 0) => ({
  statusCode,
  headers: {
    ...JSON_HEADERS,
    'Cache-Control':
      cacheSeconds > 0
        ? `public, s-maxage=${cacheSeconds}, stale-while-revalidate=${cacheSeconds * 2}`
        : 'no-store',
  },
  body: JSON.stringify(body),
});

const toIsoDate = (dateObj) => dateObj.toISOString().split('T')[0];

const normalizeRange = (rawFrom, rawTo) => {
  const now = new Date();
  const defaultTo = toIsoDate(now);
  const defaultFrom = toIsoDate(new Date(now.getTime() - 5 * 86400 * 1000));

  const dateFrom = rawFrom && DATE_RE.test(rawFrom) ? rawFrom : defaultFrom;
  const dateTo = rawTo && DATE_RE.test(rawTo) ? rawTo : defaultTo;

  const fromMs = Date.parse(`${dateFrom}T00:00:00Z`);
  const toMs = Date.parse(`${dateTo}T00:00:00Z`);
  if (Number.isNaN(fromMs) || Number.isNaN(toMs)) {
    return { dateFrom: defaultFrom, dateTo: defaultTo };
  }

  // Ensure dateFrom <= dateTo and max 10-day span (football-data.org API limit)
  if (fromMs > toMs) {
    return { dateFrom: dateTo, dateTo: dateFrom };
  }
  const maxSpanMs = 10 * 86400 * 1000;
  if (toMs - fromMs > maxSpanMs) {
    return { dateFrom: toIsoDate(new Date(toMs - maxSpanMs)), dateTo };
  }
  return { dateFrom, dateTo };
};

const buildMatchId = (matchName, date) => {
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

export const handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: JSON_HEADERS, body: '' };
  }

  if (event.httpMethod !== 'GET') {
    return buildJsonResponse(405, { error: 'Method not allowed.' });
  }

  const apiKey = (process.env.FOOTBALL_DATA_API_KEY || '').trim();
  if (!apiKey) {
    return buildJsonResponse(503, {
      code: 'MISSING_API_KEY',
      error:
        'FOOTBALL_DATA_API_KEY is not configured yet. Add your free football-data.org API key in Netlify Site Configuration → Environment variables, then redeploy.',
    });
  }

  const params = event.queryStringParameters || {};
  const { dateFrom, dateTo } = normalizeRange(params.dateFrom, params.dateTo);
  const competitions =
    params.competitions && COMP_RE.test(params.competitions.toUpperCase())
      ? params.competitions.toUpperCase()
      : '';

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
        error: 'Your FOOTBALL_DATA_API_KEY was rejected by football-data.org. Double-check the key in Netlify environment variables.',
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

    const matches = rawMatches
      .filter((m) => m && ['FINISHED', 'POSTPONED', 'CANCELLED'].includes(m.status))
      .map((m) => {
        const isVoid = m.status === 'POSTPONED' || m.status === 'CANCELLED';
        const homeTeam = String(m.homeTeam?.shortName || m.homeTeam?.name || '').trim();
        const awayTeam = String(m.awayTeam?.shortName || m.awayTeam?.name || '').trim();
        const fullHomeName = String(m.homeTeam?.name || homeTeam).trim();
        const fullAwayName = String(m.awayTeam?.name || awayTeam).trim();
        const matchDate = String(m.utcDate || '').slice(0, 10) || dateTo;
        const compCode = String(m.competition?.code || '');
        const league = LEAGUE_CODE_MAP[compCode] || String(m.competition?.name || '').slice(0, 60) || undefined;
        const matchName = `${homeTeam || fullHomeName} vs ${awayTeam || fullAwayName}`.slice(0, 100);

        const ftHome = m.score?.fullTime?.home;
        const ftAway = m.score?.fullTime?.away;
        const htHome = m.score?.halfTime?.home;
        const htAway = m.score?.halfTime?.away;

        // Skip finished entries missing numeric FT score
        if (!isVoid && (typeof ftHome !== 'number' || typeof ftAway !== 'number')) {
          return null;
        }

        const result = {
          id: buildMatchId(matchName, matchDate),
          matchName,
          homeTeam: (homeTeam || fullHomeName).slice(0, 60),
          awayTeam: (awayTeam || fullAwayName).slice(0, 60),
          date: matchDate,
          status: isVoid ? 'VOID' : 'FT',
          homeGoals: isVoid ? 0 : Math.max(0, Math.min(50, ftHome)),
          awayGoals: isVoid ? 0 : Math.max(0, Math.min(50, ftAway)),
          notes: isVoid ? `Marked ${m.status.toLowerCase()} by football-data.org.` : undefined,
        };

        if (league) result.league = league;
        if (!isVoid && typeof htHome === 'number' && typeof htAway === 'number') {
          result.htHomeGoals = Math.max(0, Math.min(50, htHome));
          result.htAwayGoals = Math.max(0, Math.min(50, htAway));
        }

        return result;
      })
      .filter(Boolean);

    // Cache on Netlify CDN for 5 minutes to protect free 10 req/min API quota
    return buildJsonResponse(
      200,
      {
        matches,
        count: matches.length,
        range: { dateFrom, dateTo },
        fetchedAt: new Date().toISOString(),
        source: 'football-data.org',
      },
      300
    );
  } catch (err) {
    return buildJsonResponse(502, {
      code: 'NETWORK_ERROR',
      error: 'Could not reach football-data.org. Try again or use Admin Score Entry.',
    });
  }
};
