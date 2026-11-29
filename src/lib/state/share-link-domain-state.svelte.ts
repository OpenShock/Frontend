import { PersistedState } from '@openshock/svelte-core/state/classes/persisted-state.svelte.js';

/**
 * The short-link base (one of `getShortLinkBases()`) the user last picked in a share link field.
 * Empty until they pick one. A stored base that is no longer configured is ignored by
 * `getSiteShortURL`, which then falls back to the default.
 */
class ShareLinkDomainState extends PersistedState<string> {
  constructor() {
    super('share-link-domain', '');
  }

  protected override deserialize(raw: string | null): string {
    return raw ?? '';
  }

  protected override serialize(value: string): string {
    return value;
  }
}

export const shareLinkDomain = new ShareLinkDomainState();

/**
 * Whether the user has dismissed the one-time "pick your link domain" callout. Set when they
 * close it or open the domain menu themselves, which shows they have found the feature.
 */
class ShareLinkIntroDismissedState extends PersistedState<boolean> {
  constructor() {
    super('share-link-domain-intro-dismissed', false);
  }

  protected override deserialize(raw: string | null): boolean {
    return raw === 'true';
  }

  protected override serialize(value: boolean): string {
    return String(value);
  }
}

export const shareLinkIntroDismissed = new ShareLinkIntroDismissedState();

/**
 * Which mounted share link field shows the callout. Pages like the public share list render one
 * field per share; only the first one to mount claims it, so the callout appears once.
 */
export const shareLinkIntroOwner = $state<{ current: symbol | null }>({ current: null });
