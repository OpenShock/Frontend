import { SIDEBAR_COOKIE_NAME } from '@openshock/svelte-core/components/ui/sidebar/constants.js';
import type { Cookies } from '@sveltejs/kit';
import { parseSidebarCookie } from './cookie.js';

/**
 * Page data for server-rendered pages, so they render the sidebar as the visitor left it.
 *
 * Returned by the server loads of the pages that render on the server only. A server load in the
 * root layout would make every browser-only page fetch `__data.json` before it can render.
 */
export function sidebarData(cookies: Cookies): { sidebarOpen: boolean } {
  return { sidebarOpen: parseSidebarCookie(cookies.get(SIDEBAR_COOKIE_NAME)) };
}
