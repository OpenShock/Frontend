<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import { ParaglideMessage } from '@inlang/paraglide-js-svelte';
  import { page } from '$app/state';
  import { PUBLIC_DEVELOPMENT_BANNER, PUBLIC_SITE_NAME } from '$app/env/public';
  import {
    BasicTags,
    OpenGraphTags,
    TwitterSummaryTags,
  } from '@openshock/svelte-core/components/metadata';
  import { SidebarProvider } from '@openshock/svelte-core/components/ui/sidebar';
  import { Toaster } from '@openshock/svelte-core/components/ui/sonner';
  import { BRAND_COLOR, buildDiscordComponentEmbed, buildMetaData } from '#lib/metadata.js';
  import { pageTitle } from '#lib/state/page-title-state.svelte.js';
  import { openGraphLocale } from '#lib/i18n/open-graph.js';
  import { onMount, untrack, type Snippet } from 'svelte';
  import { maybePromptTelemetryConsent } from '#lib/telemetry/consent-prompt.js';
  import Footer from './Footer.svelte';
  import Header from './Header.svelte';
  import Sidebar from './Sidebar.svelte';
  import '../app.css';
  import { IsMobile } from '@openshock/svelte-core/hooks';
  import { DialogManager } from '@openshock/svelte-core/components/dialog-manager';
  import { TooltipProvider } from '@openshock/svelte-core/components/ui/tooltip';
  import { readSidebarCookie } from '#lib/sidebar/cookie.js';
  import { browser } from '$app/env';

  interface Props {
    children?: Snippet;
  }

  let { children }: Props = $props();

  let meta = $derived(buildMetaData(page.url, page.data.meta));
  let discordEmbed = $derived(buildDiscordComponentEmbed(meta, PUBLIC_SITE_NAME));

  const mobile = new IsMobile();

  /**
   * Where the sidebar starts. Server-rendered pages get the cookie from their server load; a server
   * load in this layout would make every browser-only page fetch `__data.json` before rendering.
   *
   * While hydrating, it has to start from what the server rendered, or Svelte keeps markup that
   * disagrees with the state. Server-rendered pages without the value (error pages, /logout) render
   * it collapsed, and the cookie is applied after mount. Browser-only pages have no server markup
   * and read the cookie straight away, so they never flash.
   */
  function initialSidebarOpen(): boolean {
    const fromServer = page.data.sidebarOpen;
    if (!browser) return fromServer ?? false;
    const hydrating = document.querySelector('[data-slot="sidebar-wrapper"]') !== null;
    return hydrating ? (fromServer ?? false) : readSidebarCookie();
  }

  let sidebarOpen = $state(untrack(initialSidebarOpen));
  const isOpen = $derived(mobile.current ? false : sidebarOpen);

  onMount(() => {
    sidebarOpen = readSidebarCookie();
    maybePromptTelemetryConsent();
  });
</script>

<BasicTags title={pageTitle.current ?? meta.title} description={meta.description} />
<OpenGraphTags {...meta} siteName={PUBLIC_SITE_NAME} metaLocale={openGraphLocale()} />
<svelte:head>
  <!-- Discord colours the side of link embeds with this; it matches the logo. -->
  <meta name="theme-color" content={BRAND_COLOR} />
  {#if discordEmbed}
    <!-- Built from our own meta data, with `<` escaped, so it can't break out of the tag. -->
    <!-- eslint-disable-next-line svelte/no-at-html-tags -->
    {@html discordEmbed}
  {/if}
  {#if meta.type === 'profile' && meta.username}
    <meta property="profile:username" content={meta.username} />
  {/if}
</svelte:head>
<TwitterSummaryTags
  type="summary"
  title={meta.title}
  description={meta.description}
  image={meta.image}
  site="@OpenShockORG"
  creator="@OpenShockORG"
/>

<Toaster position="top-center" />

<TooltipProvider delayDuration={250}>
  <DialogManager />

  <SidebarProvider open={isOpen} onOpenChange={(v) => (sidebarOpen = v)}>
    <Sidebar />
    <!-- `h-svh` matches the sidebar wrapper; `100vh` left the page scrollable by the height of a phone's URL bar.
         `w-full` because `100vw` counts the scrollbar. -->
    <div class="flex h-svh w-full flex-1 flex-col overflow-hidden">
      {#if PUBLIC_DEVELOPMENT_BANNER}
        <div class="top-0 left-0 z-1 flex-none bg-[orangered] text-center text-white">
          <p>
            <ParaglideMessage message={m.dev_banner}>
              {#snippet b({ children })}<b>{@render children?.()}</b>{/snippet}
              {#snippet u({ children })}<u>{@render children?.()}</u>{/snippet}
            </ParaglideMessage>
          </p>
        </div>
      {/if}
      <Header />
      <main class="min-h-0 flex-1 overflow-x-hidden">
        {@render children?.()}
      </main>
      <Footer />
    </div>
  </SidebarProvider>
</TooltipProvider>
