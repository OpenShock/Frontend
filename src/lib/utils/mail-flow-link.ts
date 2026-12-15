import { replaceState } from '$app/navigation';
import { page } from '$app/state';

/**
 * The flow id and code a link from an OpenShock mail carries in its fragment, like
 * `/reset-password#id=<uuid>&code=ABCD-1234`.
 * The fragment never reaches a server, so the code stays out of every log on the way.
 */
export interface MailFlowLink {
  id: string;
  code: string;
}

export type MailFlow = 'activate' | 'reset-password' | 'verify-email';

const ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CODE_PATTERN = /^[A-Z0-9]{4}-?[A-Z0-9]{4}$/i;

function storageKey(flow: MailFlow): string {
  return `openshock:mail-flow-link:${flow}`;
}

function parse(id: string | null, code: string | null): MailFlowLink | null {
  if (id === null || code === null || !ID_PATTERN.test(id) || !CODE_PATTERN.test(code)) return null;
  const normalized = code.replace('-', '').toUpperCase();
  return { id: id.toLowerCase(), code: `${normalized.slice(0, 4)}-${normalized.slice(4)}` };
}

/** Reads a mail link from a URL fragment such as `#id=...&code=...`. */
export function parseMailFlowFragment(hash: string): MailFlowLink | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  return parse(params.get('id'), params.get('code'));
}

/**
 * The mail link this tab arrived with for a flow.
 * A link in the current fragment is kept for the rest of the tab's life and removed from the address bar,
 * so signing in on the way (by password or a provider round trip) and reloading both keep it.
 * Must run in the browser once the router is ready, e.g. in `onMount`.
 */
export function takeMailFlowLink(flow: MailFlow): MailFlowLink | null {
  const fromFragment = parseMailFlowFragment(window.location.hash);
  if (fromFragment !== null) {
    sessionStorage.setItem(storageKey(flow), JSON.stringify(fromFragment));
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- the current page, already base-prefixed
    replaceState(window.location.pathname + window.location.search, page.state);
    return fromFragment;
  }

  try {
    const stored = JSON.parse(
      sessionStorage.getItem(storageKey(flow)) ?? 'null'
    ) as Partial<MailFlowLink> | null;
    return stored ? parse(stored.id ?? null, stored.code ?? null) : null;
  } catch {
    return null;
  }
}

/** Forgets the mail link of a flow once it is used up or no longer applies. */
export function forgetMailFlowLink(flow: MailFlow): void {
  sessionStorage.removeItem(storageKey(flow));
}
