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
