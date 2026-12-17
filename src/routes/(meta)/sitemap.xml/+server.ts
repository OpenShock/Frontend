import { publicRoutes } from '#lib/utils/public-routes.js';
import { getSiteURL } from '#lib/utils/url.js';
import { PUBLIC_DISABLE_SITEMAP } from '$app/env/public';
import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

// Generated at build time, as it only depends on the routes and the site URL. Left to the server
// when disabled, since a 404 can't be prerendered.
export const prerender = !PUBLIC_DISABLE_SITEMAP;

/**
 * Public routes that are only reached through a link or a redirect, never by searching: account
 * activation (emailed link), the OAuth error page and the leaked API token report form.
 */
const NOT_INDEXED: ReadonlySet<string> = new Set(['activate', 'oauth/error', 'report/api-tokens']);

export const GET: RequestHandler = ({ setHeaders }) => {
  if (PUBLIC_DISABLE_SITEMAP) error(404);

  setHeaders({
    'content-type': 'application/xml; charset=utf-8',
    'cache-control': 'public, max-age=3600',
  });

  // The build date, as `YYYY-MM-DD` in UTC. `Date`, not `Temporal`: the polyfill is only
  // loaded in the browser (hooks.client.ts).
  const lastmod = new Date().toISOString().slice(0, 10);
  const urls = publicRoutes
    .filter((path) => !NOT_INDEXED.has(path))
    .map((path) => `  <url><loc>${getSiteURL(path).href}</loc><lastmod>${lastmod}</lastmod></url>`)
    .join('\n');

  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`
  );
};
