import '#lib/i18n/preferred-locale.js';
import { getLocale, getTextDirection, setLocale } from '#lib/paraglide/runtime.js';
import { paraglideMiddleware } from '#lib/paraglide/server.js';
import { cloudflareCspHandle } from '#lib/server/cloudflare-csp.js';
import { isShortLinkOrigin } from '#lib/utils/url.js';
import { version } from '$app/env';
import { PRIVATE_BACKEND_TLS_INSECURE } from '$app/env/private';
import { PUBLIC_GITHUB_PROJECT_URL, PUBLIC_SITE_URL } from '$app/env/public';
import { SIDEBAR_COOKIE_NAME } from '@openshock/svelte-core/components/ui/sidebar/constants.js';
import { initCoreI18n } from '@openshock/svelte-core/i18n';
import { redirect } from '@sveltejs/kit';
import { type Handle, type ServerInit, sequence } from '@sveltejs/kit/hooks';

// svelte-core renders strings of its own (dialog buttons, pagination, validation messages) from
// its own catalog. Point its runtime at ours so they follow the request's locale during SSR.
initCoreI18n({ getLocale, setLocale });

/**
 * Short-link domains only serve the routes in `(redirects)` (`/s/…`, `/usc/…`, `/t`, …). Anything
 * else requested there, including unknown paths, is sent to the same path on the main site, so
 * the app never renders on a short domain where the session cookies do not apply. Skipped when a
 * short-link origin is the site origin itself, which is the case on single-domain deployments.
 */
const shortLinkDomainHandle: Handle = ({ event, resolve }) => {
  const { url, route } = event;
  const site = new URL(PUBLIC_SITE_URL);

  if (
    url.origin !== site.origin &&
    isShortLinkOrigin(url) &&
    !route.id?.startsWith('/(redirects)/')
  ) {
    redirect(308, new URL(url.pathname + url.search, site.origin));
  }

  return resolve(event);
};

/**
 * Resolves the request's locale and scopes it to this request, so `getLocale()` and message
 * functions return it during SSR.
 * Also fills the `%lang%` and `%dir%` placeholders in app.html.
 */
const i18nHandle: Handle = ({ event, resolve }) =>
  paraglideMiddleware(event.request, ({ request, locale }) =>
    resolve(
      { ...event, request },
      {
        transformPageChunk: ({ html }) =>
          html.replace('%lang%', locale).replace('%dir%', getTextDirection(locale)),
      }
    )
  );

/**
 * Security + metadata headers for every dynamically rendered response.
 *
 * The root `_headers` file only applies to static assets on the Cloudflare
 * deploy — SSR'd pages, and everything served by the Node/Docker deploy, get
 * their headers here. Keep the two lists in sync.
 */
const securityHeadersHandle: Handle = async ({ event, resolve }) => {
  const response = await resolve(event);

  const headers: Record<string, string> = {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    // Disable powerful features we never use, so injected/compromised script can't
    // invoke them. `serial` is deliberately NOT restricted — the /terminal firmware
    // flashing flow needs Web Serial, and its default allowlist is already `self`.
    'Permissions-Policy':
      'camera=(), microphone=(), geolocation=(), payment=(), browsing-topics=()',
    // Severs `window.opener` from windows other origins open to us (tab-nabbing);
    // `allow-popups` keeps popups we open ourselves (e.g. Turnstile) working.
    'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
    'Cross-Origin-Resource-Policy': 'same-origin',
    // Project metadata for the curious.
    'X-Source-Code': PUBLIC_GITHUB_PROJECT_URL,
  };
  for (const [name, value] of Object.entries(headers)) {
    response.headers.set(name, value);
  }

  return response;
};

/**
 * Pages whose HTML depends only on the locale and the sidebar cookie, never on who is asking.
 * Their own `cache-control` sets how long a copy lives.
 */
const EDGE_CACHED_ROUTES = new Set(['/']);

/** Cloudflare's per-colo cache, or undefined off Cloudflare (Node adapter, dev). */
function edgeCache(): Cache | undefined {
  return typeof caches !== 'undefined' && 'default' in caches
    ? (caches as CacheStorage & { default: Cache }).default
    : undefined;
}

/**
 * Serves public pages from Cloudflare's cache instead of rendering them on every request.
 *
 * A Worker runs in front of the CDN cache, so a `cache-control` header on its response alone
 * never saves a render. This stores the rendered page through the Cache API, keyed by everything
 * the HTML varies on. It relies on the CSP using hashes rather than nonces (see vite.config.ts),
 * since a cached page would otherwise hand the same nonce to every visitor.
 */
const edgeCacheHandle: Handle = async ({ event, resolve }) => {
  const cache = edgeCache();
  if (
    !cache ||
    event.request.method !== 'GET' ||
    event.isDataRequest ||
    event.url.search ||
    !EDGE_CACHED_ROUTES.has(event.route.id ?? '')
  ) {
    return resolve(event);
  }

  const keyUrl = new URL(event.url.pathname, event.url.origin);
  // The build, so a deploy never serves a page that points at the previous build's JS and CSS.
  keyUrl.searchParams.set('v', version);
  keyUrl.searchParams.set('locale', getLocale());
  keyUrl.searchParams.set('sidebar', String(event.cookies.get(SIDEBAR_COOKIE_NAME) === 'true'));
  const key = new Request(keyUrl);

  const hit = await cache.match(key);
  if (hit) {
    // Copied, as SvelteKit may still add headers and cached responses can't be changed.
    const response = new Response(hit.body, hit);
    response.headers.set('X-Edge-Cache', 'HIT');
    return response;
  }

  const response = await resolve(event);
  if (response.status === 200 && !response.headers.has('set-cookie')) {
    // Awaited, as the adapter exposes no `waitUntil`. Only a miss pays for it.
    await cache.put(key, response.clone());
  }
  response.headers.set('X-Edge-Cache', 'MISS');
  return response;
};

export const handle = sequence(
  shortLinkDomainHandle,
  i18nHandle,
  cloudflareCspHandle,
  edgeCacheHandle,
  securityHeadersHandle
);

/**
 * Runs once when the SvelteKit server boots (Node adapter), before any request
 * is handled.
 *
 * When `PRIVATE_BACKEND_TLS_INSECURE=true`, disable TLS certificate validation for
 * server-side requests. SvelteKit's server-side API calls go through Node's
 * global `fetch` (undici), which rejects self-signed / untrusted certificates
 * with `UNABLE_TO_VERIFY_LEAF_SIGNATURE` / `SELF_SIGNED_CERT_IN_CHAIN` — so an
 * OpenShock backend served over HTTPS with a self-signed cert breaks SSR data
 * loads even though the browser (which the user has told to trust the cert)
 * works fine.
 *
 * Node's global fetch honours `NODE_TLS_REJECT_UNAUTHORIZED`, so setting it here
 * (before the first fetch) lets those server-side calls through.
 *
 * This is INSECURE — it disables cert verification for all outgoing TLS from the
 * server process. Only enable it for a trusted self-signed backend in
 * development or on an isolated/self-hosted network. Never enable it in a real
 * production deployment.
 */
export const init: ServerInit = () => {
  // `typeof process` guard: on the Cloudflare adapter there is no Node `process`
  // and no self-signed-cert scenario, so this is a no-op there.
  if (PRIVATE_BACKEND_TLS_INSECURE && typeof process !== 'undefined') {
    process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
    console.warn(
      '[hooks.server] PRIVATE_BACKEND_TLS_INSECURE=true — TLS certificate validation is DISABLED for ' +
        'server-side requests. This is insecure; use it only with a trusted self-signed backend.'
    );
  }
};
