<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import {
    shareLinkDomain,
    shareLinkIntroDismissed,
    shareLinkIntroOwner,
  } from '#lib/state/share-link-domain-state.svelte.js';
  import { getShortLinkBases, getSiteShortURL } from '#lib/utils/url.js';
  import type { Path } from '$app/types';
  import { ChevronDown, CircleCheckBig, Copy, Info, Sparkles, X } from '@lucide/svelte';
  import { Button } from '@openshock/svelte-core/components/ui/button';
  import * as DropdownMenu from '@openshock/svelte-core/components/ui/dropdown-menu';
  import * as Popover from '@openshock/svelte-core/components/ui/popover';
  import * as Tooltip from '@openshock/svelte-core/components/ui/tooltip';
  import { cn, useClipboard } from '@openshock/svelte-core/utils';
  import { onMount, type Snippet } from 'svelte';
  import { scale } from 'svelte/transition';

  interface Props {
    /** Share-link route on the short domain, e.g. `s/{id}` or `usc/{code}`. */
    path: Path;
    class?: string;
    icon?: Snippet;
    /** Allow the one-time domain picker callout, off where the viewer does not own the link. */
    intro?: boolean;
  }

  let { path, class: className, icon, intro = true }: Props = $props();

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

  // One-time callout introducing the domain picker. Claimed on mount, so it is client-only (the
  // dismissal lives in localStorage) and only the first field on a page shows it.
  const introId = Symbol('share-link-intro');
  let domainTrigger = $state<HTMLElement | null>(null);
  const showIntro = $derived(
    bases.length > 1 &&
      !shareLinkIntroDismissed.value &&
      shareLinkIntroOwner.current === introId &&
      domainTrigger !== null
  );

  onMount(() => {
    if (!intro || bases.length < 2 || shareLinkIntroDismissed.value) return;
    if (shareLinkIntroOwner.current === null) shareLinkIntroOwner.current = introId;
    return () => {
      if (shareLinkIntroOwner.current === introId) shareLinkIntroOwner.current = null;
    };
  });

  function dismissIntro() {
    shareLinkIntroDismissed.value = true;
  }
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
    <DropdownMenu.Root onOpenChange={(open) => open && dismissIntro()}>
      <DropdownMenu.Trigger
        bind:ref={domainTrigger}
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
      class="text-muted-foreground mr-2 w-0 min-w-0 grow outline-none!"
      type="text"
      value={suffix}
      readonly
      disabled
    />

    <Tooltip.Root>
      <Tooltip.Trigger
        class="text-muted-foreground hover:text-foreground focus-visible:ring-ring mr-2 shrink-0 rounded-full focus-visible:ring-2 focus-visible:outline-none"
        aria-label={m.share_link_domain_info()}
      >
        <Info class="size-4" />
      </Tooltip.Trigger>
      <Tooltip.Content class="max-w-60">{m.share_link_domain_info()}</Tooltip.Content>
    </Tooltip.Root>

    <Popover.Root open={showIntro} onOpenChange={(open) => !open && dismissIntro()}>
      <Popover.Content
        customAnchor={domainTrigger}
        side="bottom"
        align="start"
        sideOffset={8}
        trapFocus={false}
        interactOutsideBehavior="ignore"
        onOpenAutoFocus={(e) => e.preventDefault()}
        onCloseAutoFocus={(e) => e.preventDefault()}
        class="w-72"
      >
        <div class="flex items-start gap-2">
          <Sparkles class="text-primary mt-0.5 size-4 shrink-0" />
          <div class="flex min-w-0 flex-col gap-1">
            <p class="font-medium">{m.share_link_domain_intro_title()}</p>
            <p class="text-muted-foreground text-xs">{m.share_link_domain_intro_desc()}</p>
          </div>
          <button
            type="button"
            class="text-muted-foreground hover:text-foreground -mt-0.5 -mr-0.5 shrink-0 rounded-sm p-0.5"
            aria-label={m.share_link_domain_intro_dismiss()}
            onclick={dismissIntro}
          >
            <X class="size-3.5" />
          </button>
        </div>
        <Button size="sm" class="self-end" onclick={dismissIntro}>
          {m.share_link_domain_intro_dismiss()}
        </Button>
      </Popover.Content>
    </Popover.Root>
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
