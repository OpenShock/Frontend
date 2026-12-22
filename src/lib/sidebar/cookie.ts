import { SIDEBAR_COOKIE_NAME } from '@openshock/svelte-core/components/ui/sidebar/constants.js';

/** The sidebar's persisted open state, from a cookie value. Unset means collapsed. */
export function parseSidebarCookie(value: string | undefined): boolean {
  return value === 'true';
}

/** The sidebar's persisted open state, read in the browser. */
export function readSidebarCookie(): boolean {
  const prefix = `${SIDEBAR_COOKIE_NAME}=`;
  const entry = document.cookie.split('; ').find((c) => c.startsWith(prefix));
  return parseSidebarCookie(entry?.slice(prefix.length));
}
