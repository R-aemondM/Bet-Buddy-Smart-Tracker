/**
 * Cloudflare Worker entrypoint with Static Assets.
 * - Routes /api/fetch-scores to the server-side football-data.org fetcher
 *   using env.FOOTBALL_DATA_API_KEY (private secret).
 * - Serves all other requests from the built Vite app in ./dist (env.ASSETS).
 */

import { onRequest as handleFetchScores } from './functions/api/fetch-scores.js';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/api/fetch-scores' || url.pathname === '/api/fetch-scores/') {
      return handleFetchScores({
        request,
        env,
        waitUntil: ctx.waitUntil.bind(ctx),
      });
    }

    return env.ASSETS.fetch(request);
  },
};
