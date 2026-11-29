import { afterNavigate, goto } from '$app/navigation';
import { asset, match } from '$app/paths';
import { page } from '$app/state';
import type { AssetPath, Path, PathnameWithSearchOrHash } from '$app/types';

import {
  PUBLIC_ALLOW_INSECURE_LOCAL_API,
  PUBLIC_BACKEND_API_URL,
  PUBLIC_SHARE_LINK_URLS,
  PUBLIC_SITE_SHORT_URL,
  PUBLIC_SITE_URL,
} from '$app/env/public';

import { tick } from 'svelte';
// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Default query parameter name used for login/signup redirect targets. */
export const REDIRECT_QUERY_PARAM = 'redirect';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type BackendApiVersion = 1 | 2;

/**
 * A path segment for the backend API, always prefixed with a version number.
 *
 * @example "1"
 * @example "2/account/login"
 */
export type BackendPath = `${BackendApiVersion}` | `${BackendApiVersion}/${string}`;

// ---------------------------------------------------------------------------
// Backend
// ---------------------------------------------------------------------------

/**
 * Builds a fully-qualified URL for the backend API.
 *
 * The base URL is read from `PUBLIC_BACKEND_API_URL`. An optional
 * version-prefixed path is appended when provided.
 *
 * @param path - Version-prefixed resource path (e.g. `"2/account/login"`)
 * @returns A `URL` pointing at the backend resource
 *
 * @throws {Error} If `PUBLIC_BACKEND_API_URL` is not HTTPS
 * @throws {Error} If `PUBLIC_BACKEND_API_URL` contains query params or a hash
 *
 * @example
 * ```ts
 * getBackendURL();                 // https://api.example.com/
 * getBackendURL("2/account/login") // https://api.example.com/2/account/login
 * ```
 */
export function getBackendURL(path?: BackendPath): URL {
  const url = new URL(PUBLIC_BACKEND_API_URL);

  // Mirrors the exemption in `src/env.ts`: the integration stack's API is plain HTTP on loopback.
  const loopback =
    url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname === '[::1]';
  if (url.protocol !== 'https:' && !(PUBLIC_ALLOW_INSECURE_LOCAL_API && loopback)) {
    throw new Error('PUBLIC_BACKEND_API_URL must be an HTTPS URL');
  }

  if (url.search || url.hash) {
    throw new Error('PUBLIC_BACKEND_API_URL must not contain query parameters or hash fragments');
  }

  if (path !== undefined) {
    // Ensure exactly one slash between the base pathname and the appended path
    const base = url.pathname.endsWith('/') ? url.pathname : `${url.pathname}/`;
    const suffix = path.startsWith('/') ? path.slice(1) : path;
    url.pathname = base + suffix;
  }

  return url;
}

/**
 * Builds the live-control-gateway WebSocket URL from the parts the backend advertises
 * (`host`, `port`, and a full `path` that already includes the gateway's path prefix and the
 * `/…/ws/live/{hubId}` route). The port is only included when it differs from the default 443,
 * so a default-layout gateway yields `wss://host/…` exactly as before.
 *
 * @example
 * getGatewayWsURL('gw.example.com', 443, '/1/ws/live/abc')       // wss://gw.example.com/1/ws/live/abc
 * getGatewayWsURL('example.com', 8080, '/gateway/1/ws/live/abc') // wss://example.com:8080/gateway/1/ws/live/abc
 */
export function getGatewayWsURL(host: string, port: number, path: string): string {
  const authority = port === 443 ? host : `${host}:${port}`;
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `wss://${authority}${normalizedPath}`;
}

// ---------------------------------------------------------------------------
// Site URLs
// ---------------------------------------------------------------------------

/**
 * The configured SvelteKit base path, without a trailing slash (`''` when the
 * app is served from the domain root).
 *
 * SvelteKit 3 removed the `base` export from `$app/paths`, and `resolve()` is not a
 * substitute here: with `paths.relative` (the default) it returns a path relative to the
 * page being rendered, which cannot be compared against `page.url.pathname` or used to
 * build the absolute URLs {@link getSiteURL} hands to canonical tags and the sitemap.
 * `vite.config.ts` derives kit's `base` from `PUBLIC_SITE_URL`'s pathname; deriving it
 * the same way here always yields the absolute base path.
 */
export function basePath(): string {
  const { pathname } = new URL(PUBLIC_SITE_URL);
  return pathname.replace(/\/+$/, '');
}

/**
 * Prefixes a pathname with the configured SvelteKit base path.
 *
 * Unlike `$app/paths.resolve`, this returns an absolute path (see {@link basePath}) and
 * accepts a union-typed pathname — `resolve` is generic over a single literal path, so it
 * cannot take a value typed as the whole {@link Path} union. It does **not** resolve route
 * IDs or populate dynamic parameters either; it simply concatenates the base path with a
 * concrete pathname.
 *
 * @param path - A concrete internal pathname (e.g. `settings/account`)
 * @returns The pathname prefixed with the current base path
 */
export function prefixBase(path: PathnameWithSearchOrHash): string {
  return `${basePath()}/${path}`;
}

/**
 * Builds a fully-qualified site URL from an internal pathname.
 *
 * @param path         - Internal pathname (e.g. `settings/account`)
 * @param searchParams - Optional query parameters to append
 * @returns A `URL` rooted at `PUBLIC_SITE_URL`
 */
export function getSiteURL(path: Path, searchParams?: URLSearchParams): URL {
  const url = new URL(prefixBase(path), PUBLIC_SITE_URL);

  if (searchParams !== undefined) {
    searchParams.forEach((value, key) => url.searchParams.set(key, value));
  }

  return url;
}

/**
 * Builds a fully-qualified URL for a static asset.
 *
 * @param path - Asset path as typed by `$app/types.Asset`
 * @returns A `URL` rooted at `PUBLIC_SITE_URL`
 */
export function getSiteAssetURL(path: AssetPath): URL {
  return new URL(asset(path), PUBLIC_SITE_URL);
}

/**
 * The bases share links can be built on: `PUBLIC_SITE_SHORT_URL` first (the
 * default), then the extra domains from `PUBLIC_SHARE_LINK_URLS`, in configured
 * order with duplicates removed.
 */
export function getShortLinkBases(): string[] {
  const bases = [PUBLIC_SITE_SHORT_URL, ...(PUBLIC_SHARE_LINK_URLS ?? '').split(',')]
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => new URL(entry).href);
  return [...new Set(bases)];
}

/**
 * Builds a short URL for sharing on one of the configured short-link domains.
 *
 * @param path - Internal pathname to append
 * @param base - One of {@link getShortLinkBases}. Falls back to the first
 *               configured base when omitted or no longer configured.
 * @returns A `URL` using the short domain
 */
export function getSiteShortURL(path: Path, base?: string): URL {
  const bases = getShortLinkBases();
  const url = new URL(base !== undefined && bases.includes(base) ? base : bases[0]);
  url.pathname = `${url.pathname.replace(/\/+$/, '')}/${path}`;
  return url;
}

/**
 * Returns `true` when the request URL's origin matches any of the configured
 * share-link domains (`PUBLIC_SITE_SHORT_URL` or `PUBLIC_SHARE_LINK_URLS`).
 */
export function isShortLinkOrigin(url: URL): boolean {
  return getShortLinkBases().some((base) => new URL(base).origin === url.origin);
}

// ---------------------------------------------------------------------------
// Navigation helpers
// ---------------------------------------------------------------------------

/**
 * Returns `true` when the given URL is a same-origin HTTP(S) URL
 * relative to `PUBLIC_SITE_URL`.
 *
 * This is a pure, synchronous check — it does **not** verify that the
 * pathname matches a known route (that requires an async `match()` call).
 *
 * @param value - The raw redirect url to validate
 * @returns Whether the value is a safe, same-origin redirect target
 */
export function isValidRedirectURL(url: URL): boolean {
  const expected = new URL(PUBLIC_SITE_URL);

  const isHttp = url.protocol === 'http:' || url.protocol === 'https:';
  const sameOrigin = url.origin === expected.origin;

  return isHttp && sameOrigin;
}

/**
 * Returns `true` when the given string is a same-origin HTTP(S) URL
 * relative to `PUBLIC_SITE_URL`.
 *
 * This is a pure, synchronous check — it does **not** verify that the
 * pathname matches a known route (that requires an async `match()` call).
 *
 * @param value - The raw redirect value to validate
 * @returns Whether the value is a safe, same-origin redirect target
 */
export function isValidRedirectParam(value: string): boolean {
  try {
    // Try as absolute URL first — gets real origin checking
    return isValidRedirectURL(new URL(value));
  } catch {
    // Relative path — resolve against our origin to catch protocol-relative
    // URLs like //evil.com, then verify the result is still same-origin
    try {
      return isValidRedirectURL(new URL(value, PUBLIC_SITE_URL));
    } catch {
      return false;
    }
  }
}

/**
 * URL schemes that must never be used as a token redirect target. Navigating
 * `window.location` to any of these can execute script or render
 * attacker-controlled content in the page's origin.
 */
const DANGEROUS_REDIRECT_SCHEMES = new Set(['javascript:', 'data:', 'vbscript:', 'file:', 'blob:']);

/** Loopback hostnames permitted for local `http(s)` token redirect targets. */
const LOOPBACK_HOSTNAMES = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

/**
 * Validates a `redirect_uri` for the external-application API-token grant flow.
 *
 * In that flow a freshly minted token is handed to an external app by
 * navigating the browser to its redirect URI, so this is deliberately more
 * permissive than {@link isValidRedirectParam} — it allows custom application
 * schemes (e.g. `shockosc://callback`) and remote `https` origins (for
 * web-based integrations). To prevent the token from being exfiltrated it
 * rejects:
 *  - dangerous schemes that can execute script or render HTML
 *    (`javascript:`, `data:`, …)
 *  - remote cleartext `http` origins — a token must never travel unencrypted
 *    to a remote origin; `http` is only allowed for loopback addresses (for
 *    local apps)
 *
 * @param value - The raw `redirect_uri` query parameter
 * @returns Whether the value is a safe token redirect target
 */
export function isValidTokenRedirectUri(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }

  if (DANGEROUS_REDIRECT_SCHEMES.has(url.protocol)) return false;

  // Cleartext http may only target loopback — a token must never travel
  // unencrypted to a remote origin. https and custom (application) schemes are
  // allowed through, since https keeps the token confidential in transit.
  if (url.protocol === 'http:') {
    return LOOPBACK_HOSTNAMES.has(url.hostname);
  }

  return true;
}

/**
 * Strips an invalid redirect query parameter from the current URL bar.
 *
 * Reads the given query parameter from SvelteKit's {@link page} state.
 * If it is present and fails {@link isValidRedirectParam}, the parameter
 * is removed via a shallow `goto` so the user never sees
 * a suspicious value in their address bar.
 *
 * Must be called after the SvelteKit router is initialised (e.g. in
 * `onMount`).
 *
 * @param queryParam - Name of the query parameter to check (default {@link REDIRECT_QUERY_PARAM})
 * @returns `true` when a malicious parameter was stripped, `false` otherwise
 */
export function sanitizeRedirectSearchParam(queryParam: string = REDIRECT_QUERY_PARAM): boolean {
  const value = page.url.searchParams.get(queryParam);
  if (value === null) return false;

  if (!isValidRedirectParam(value)) {
    const sanitized = new URL(page.url.href);
    sanitized.searchParams.delete(queryParam);
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- current page URL, already base-prefixed
    goto(sanitized, { shallow: true, replace: true });
    return true;
  }

  return false;
}

/**
 * Registers an {@link afterNavigate} handler that reads a one-shot query
 * parameter, hands its value to a callback, then strips it from the URL bar.
 *
 * Use this for transient signals carried in the URL — e.g. an OAuth `error`
 * code passed back via redirect. The callback typically stashes the value in
 * component state so the UI no longer depends on the query string, after which
 * the parameter is removed via a shallow `goto`. This keeps the code out
 * of the address bar and prevents it from reappearing on refresh.
 *
 * If the callback navigates away (or otherwise wants the parameter left
 * intact), it can return `false` to skip the strip. A return of `void`/`true`
 * strips as normal. The callback may be async and is awaited before stripping.
 *
 * Must be called synchronously during component initialisation (same
 * constraint as {@link afterNavigate}). The handler is automatically torn
 * down when the component is destroyed.
 *
 * @param queryParam - Name of the query parameter to consume
 * @param onValue    - Called with the parameter value when it is present;
 *                     return `false` to skip stripping the parameter
 *
 * @example
 * ```ts
 * // Consume and strip:
 * consumeSearchParam('error', (code) => {
 *   oauthError = code;
 * });
 *
 * // Redirect on a specific value, leaving the param for the destination:
 * consumeSearchParam('error', async (code) => {
 *   if (code === 'emailAlreadyRegistered') {
 *     await goto(resolve(`login?error=${encodeURIComponent(code)}`), { replace: true });
 *     return false;
 *   }
 *   errorCode = code;
 * });
 * ```
 */
export function consumeSearchParam(
  queryParam: string,
  onValue: (value: string) => boolean | void | Promise<boolean | void>
): void {
  afterNavigate(async ({ shallow }) => {
    if (shallow) return;

    const value = page.url.searchParams.get(queryParam);
    if (value === null) return;

    const result = await onValue(value);
    if (result === false) return;

    await tick();

    const stripped = new URL(page.url.href);
    stripped.searchParams.delete(queryParam);
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- current page URL, already base-prefixed
    goto(stripped, { shallow: true, replace: true });
  });
}

/**
 * Strips the configured SvelteKit {@link base} path prefix from a pathname.
 *
 * Returns the pathname unchanged when it does not start with the base path.
 *
 * @param path - A pathname that may include the base prefix
 * @returns The pathname without the base prefix
 */
function stripBase(path: string): string {
  const base = basePath();
  if (base && path.startsWith(base)) {
    return path.slice(base.length) || '/';
  }
  return path;
}

/**
 * Navigates to a redirect target read from a URL query parameter,
 * falling back to a safe internal pathname when the parameter is
 * missing or doesn't match a known route.
 *
 * The pathname, query string, and hash fragment from the redirect
 * parameter are preserved when the target is valid. Only same-origin,
 * HTTP(S) URLs whose pathname matches a known route are accepted;
 * everything else falls back to {@link fallback}.
 *
 * @param fallback   - Safe fallback pathname if redirect is missing/invalid
 * @param queryParam - Name of the query parameter holding the redirect target
 *
 * @example
 * ```ts
 * // URL: /login?redirect=/settings/account%3Ftab%3Dsecurity
 * await gotoQueryRedirectOrFallback('home', 'redirect');
 * // → navigates to /settings/account?tab=security (if it matches a route)
 * // → otherwise navigates to /home
 * ```
 */
export async function gotoQueryRedirectOrFallback(
  fallback: Path,
  queryParam: string = REDIRECT_QUERY_PARAM
) {
  let target: PathnameWithSearchOrHash = fallback;
  const redirectParam = page.url.searchParams.get(queryParam);

  if (redirectParam !== null && isValidRedirectParam(redirectParam)) {
    const parsed = new URL(redirectParam, PUBLIC_SITE_URL);
    let pathname = parsed.pathname;

    // Try stripping the base path prefix first (the redirect value
    // likely includes the base, e.g. from page.url.pathname).
    const stripped = stripBase(pathname);
    let matched = stripped !== pathname ? await match(stripped) : null;

    if (matched !== null) {
      pathname = stripped;
    } else {
      // Fall back to matching the raw pathname (already base-less).
      matched = await match(pathname);
    }

    if (matched !== null) {
      // `Path` values are relative to the base path and carry no leading slash.
      const relative = pathname.replace(/^\//, '');
      target = (relative + parsed.search + parsed.hash) as PathnameWithSearchOrHash;
    }
  }

  // eslint-disable-next-line svelte/no-navigation-without-resolve -- target is a validated, base-relative path; resolve() can't take a dynamic pathname
  await goto(prefixBase(target));
}
