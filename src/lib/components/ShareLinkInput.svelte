<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import { shareLinkDomain } from '#lib/state/share-link-domain-state.svelte.js';
  import { getShortLinkBases, getSiteShortURL } from '#lib/utils/url.js';
  import type { Path } from '$app/types';
  import { ChevronDown, CircleCheckBig, Copy } from '@lucide/svelte';
  import * as DropdownMenu from '@openshock/svelte-core/components/ui/dropdown-menu';
  import { cn, useClipboard } from '@openshock/svelte-core/utils';
  import type { Snippet } from 'svelte';
  import { scale } from 'svelte/transition';

  interface Props {
    /** Share-link route on the short domain, e.g. `s/{id}` or `usc/{code}`. */
    path: Path;
    class?: string;
    icon?: Snippet;
  }

  let { path, class: className, icon }: Props = $props();

  const bases = getShortLinkBases();
  const clip = useClipboard();

  /** `host` plus any sub-path of a base, without the scheme or trailing slash. */
  function label(base: string): string {
    const url = new URL(base);
    return url.host + url.pathname.replace(/\/+$/, '');
  }

  // A stored choice that is no longer configured falls back to the default.
  const selected = $derived(
    bases.includes(shareLinkDomain.value) ? shareLinkDomain.value : bases[0]
  );
  const url = $derived(getSiteShortURL(path, selected));
  // The part after the domain label, e.g. `/s/{id}`.
  const suffix = $derived(url.href.slice(selected.replace(/\/+$/, '').length));
</script>

<div
  class={cn(
    'border-input bg-background ring-offset-background flex h-10 w-full flex-row items-center rounded-md border px-3 py-2 text-base md:text-sm',
    className
  )}
>
  {#if icon}
    {@render icon()}
  {/if}

  {#if bases.length > 1}
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        class="hover:bg-accent focus-visible:ring-ring ml-2 flex shrink-0 items-center gap-1 rounded-sm px-1 font-medium focus-visible:ring-2 focus-visible:outline-none"
        title={m.share_link_domain_select()}
        aria-label={m.share_link_domain_select()}
      >
        {label(selected)}
        <ChevronDown class="size-3.5 opacity-60" />
      </DropdownMenu.Trigger>
      <!-- The default width tracks the trigger, which is only as wide as the current domain, so
           longer domains would run into the check mark. Size to the items instead. -->
      <DropdownMenu.Content align="start" class="w-auto min-w-(--bits-dropdown-menu-anchor-width)">
        <DropdownMenu.RadioGroup
          value={selected}
          onValueChange={(value) => (shareLinkDomain.value = value)}
        >
          {#each bases as base (base)}
            <DropdownMenu.RadioItem value={base}>{label(base)}</DropdownMenu.RadioItem>
          {/each}
        </DropdownMenu.RadioGroup>
      </DropdownMenu.Content>
    </DropdownMenu.Root>
    <input
      class="text-muted-foreground mr-3 w-0 min-w-0 grow outline-none!"
      type="text"
      value={suffix}
      readonly
      disabled
    />
  {:else}
    <input
      class="mx-3 w-0 min-w-0 grow outline-none!"
      type="text"
      value={url.host + url.pathname}
      readonly
      disabled
    />
  {/if}

  <button
    onclick={() => clip.copy(url.href)}
    class="transition-in-place shrink-0"
    title={clip.copied ? m.share_link_copied() : m.share_link_copy()}
    type="button"
  >
    {#if clip.copied}
      <span transition:scale>
        <CircleCheckBig size="20" />
      </span>
    {:else}
      <span transition:scale>
        <Copy size="20" />
      </span>
    {/if}
  </button>
</div>
