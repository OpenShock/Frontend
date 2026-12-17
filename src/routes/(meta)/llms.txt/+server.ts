import { getSiteDescription } from '#lib/metadata.js';
import { paths } from '#lib/utils/public-routes.js';
import { getBackendURL, getSiteURL } from '#lib/utils/url.js';
import {
  PUBLIC_DISABLE_LLMS_TXT,
  PUBLIC_DISCORD_INVITE_URL,
  PUBLIC_GITHUB_PROJECT_URL,
  PUBLIC_SITE_NAME,
} from '$app/env/public';
import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

// Generated at build time, as it only depends on the routes and build-time settings. Left to the
// server when disabled, since a 404 can't be prerendered.
export const prerender = !PUBLIC_DISABLE_LLMS_TXT;

// Internal-only top-level segments we don't want to disclose to crawlers.
const HIDDEN_SEGMENTS: ReadonlySet<string> = new Set(['admin', 'hangfire']);

export const GET: RequestHandler = ({ setHeaders }) => {
  if (PUBLIC_DISABLE_LLMS_TXT) error(404);

  setHeaders({
    'content-type': 'text/plain; charset=utf-8',
    'cache-control': 'public, max-age=3600',
  });

  // llms.txt is not localized, so it always uses English.
  const summary = getSiteDescription({ locale: 'en' });

  // Public, linkable routes grouped by role.
  const publicPaths = paths
    .filter((p) => !p.categories.includes('app') && p.parameters.length === 0)
    .toSorted((a, b) => a.path.localeCompare(b.path));

  const generalPages = publicPaths.filter((p) => p.categories.length === 0);
  const authPages = publicPaths.filter((p) => p.categories.includes('auth'));

  const renderLinks = (list: typeof publicPaths) =>
    list.map((p) => `- [/${p.path}](${getSiteURL(p.path).href})`).join('\n');

  const generalList = renderLinks(generalPages);
  const authList = renderLinks(authPages);

  // One OpenAPI document covers every backend API version.
  const openApiURL = new URL('/openapi.json', getBackendURL()).href;

  // Authenticated app routes — listed for crawlers with a "not indexable" notice.
  const appPaths = paths
    .filter((p) => p.categories.includes('app'))
    .filter((p) => !HIDDEN_SEGMENTS.has(p.path.split('/')[0] ?? ''));

  const appSegments = [
    ...new Set(
      appPaths.map((p) => p.path.split('/')[0]).filter((seg): seg is string => Boolean(seg))
    ),
  ]
    .sort()
    .map((seg) => `\`/${seg}\``)
    .join(', ');

  const appList = appPaths
    .map((p) => p.path)
    .toSorted()
    .map((path) => `- /${path}`)
    .join('\n');

  const body = `# ${PUBLIC_SITE_NAME}

> ${summary}

${PUBLIC_SITE_NAME} is the web frontend of the OpenShock platform. Authenticated users manage \
hubs (ESP32-based bridges), shockers, share permissions, API tokens, and live control \
sessions. Unauthenticated visitors can flash firmware to a device over WebSerial or sign \
up for an account.

## Public pages

${generalList}

## Authentication pages

${authList}

## External resources

- [openshock.org](https://openshock.org): project website
- [wiki.openshock.org](https://wiki.openshock.org): user and developer documentation
- [GitHub](${PUBLIC_GITHUB_PROJECT_URL}): source code and issues
- [Discord](${PUBLIC_DISCORD_INVITE_URL}): community chat and support

## Backend API

- [OpenAPI spec](${openApiURL})

## Notes for crawlers

Routes under ${appSegments} require authentication and contain user-specific \
data — not indexable:

${appList}
`;

  return new Response(body);
};
