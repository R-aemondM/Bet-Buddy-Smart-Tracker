/**
 * Netlify Scheduled Function (Hourly):
 * Periodically warms the CDN-cached football-data.org fixture & score feed
 * so opening Hot Streak serves preloaded fixtures & fresh results immediately
 * while staying far inside Netlify Free credits and football-data.org's 10 req/min cap.
 */

export default async () => {
  const siteUrl = (process.env.URL || process.env.DEPLOY_PRIME_URL || '').replace(/\/+$/, '');
  if (!siteUrl || !process.env.FOOTBALL_DATA_API_KEY) {
    return new Response(
      JSON.stringify({
        skipped: true,
        reason: !process.env.FOOTBALL_DATA_API_KEY
          ? 'FOOTBALL_DATA_API_KEY not set'
          : 'Site URL unavailable',
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }

  try {
    const [fixturesRes, resultsRes] = await Promise.all([
      fetch(`${siteUrl}/api/fetch-scores?mode=fixtures`),
      fetch(`${siteUrl}/api/fetch-scores?mode=results`),
    ]);

    const fixturesData = fixturesRes.ok ? await fixturesRes.json().catch(() => null) : null;
    const resultsData = resultsRes.ok ? await resultsRes.json().catch(() => null) : null;

    return new Response(
      JSON.stringify({
        ok: true,
        warmedAt: new Date().toISOString(),
        fixturesStatus: fixturesRes.status,
        fixturesCount: fixturesData?.fixtureCount ?? 0,
        resultsStatus: resultsRes.status,
        resultsCount: resultsData?.resultCount ?? 0,
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ ok: false, error: err?.message || 'Warm-up failed' }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }
};

export const config = {
  schedule: '0 * * * *',
};
