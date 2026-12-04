import { onDestroy, untrack } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';

const _slots = new SvelteMap<symbol, string | undefined>();

/**
 * The tab title pages register from data they load in the browser.
 * The root layout shows it in place of the title from `page.data.meta`.
 * Effects never run on the server, so server renders always use `page.data.meta`.
 */
export const pageTitle = {
  get current(): string | undefined {
    return Array.from(_slots.values()).findLast((title) => title !== undefined);
  },
};

/** Sets the tab title while the calling component is mounted; `undefined` keeps the default. */
export function registerPageTitle(titleFn: () => string | undefined): void {
  const id = Symbol();
  _slots.set(id, undefined);

  $effect(() => {
    const title = titleFn();
    untrack(() => {
      _slots.set(id, title);
    });
  });

  onDestroy(() => {
    _slots.delete(id);
  });
}
