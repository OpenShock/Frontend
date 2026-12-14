<script lang="ts">
  import { afterNavigate } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { PUBLIC_SITE_NAME } from '$app/env/public';
  import {
    BasicTags,
    OpenGraphTags,
    TwitterSummaryTags,
  } from '@openshock/svelte-core/components/metadata';
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import { getSiteAssetURL, isValidRedirectURL } from '#lib/utils/url.js';
  import { openGraphLocale } from '#lib/i18n/open-graph.js';
  import { m } from '#lib/paraglide/messages.js';

  let previousPath = $state<string>(resolve('/'));

  afterNavigate(({ from, shallow }) => {
    if (shallow) return;

    if (from?.url != null && isValidRedirectURL(from.url)) {
      previousPath = from.url.pathname;
    }
  });

  // SvelteKit's own messages are always English, so swap those for translated ones.
  // Messages thrown by the app itself are shown as they are.
  function errorHeading(message: string | undefined): string {
    if (message === 'Not Found') return m.error_not_found_message();
    if (message === undefined || message === 'Internal Error') return m.error_fallback_message();
    return message;
  }

  const meta = {
    title: m.error_meta_title(),
    description: m.error_meta_description(),
    image: { src: getSiteAssetURL('icon-512.png').href, alt: m.error_meta_logo_alt() },
  };
</script>

<BasicTags {...meta} />
<OpenGraphTags
  type="website"
  {...meta}
  url={page.url.origin}
  siteName={PUBLIC_SITE_NAME}
  determiner="auto"
  metaLocale={openGraphLocale()}
/>

<TwitterSummaryTags type="summary" {...meta} site="@OpenShockORG" creator="@OpenShockORG" />

<div class="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-center">
  <div class="text-primary/20 text-[8rem] leading-none font-black select-none sm:text-[12rem]">
    {page.status}
  </div>

  <p class="text-foreground mt-2 text-xl font-semibold">
    {errorHeading(page.error?.message)}
  </p>

  <p class="text-muted-foreground mt-1 text-sm">
    {page.status === 404 ? m.error_not_found_description() : m.error_unexpected_description()}
  </p>
  <!-- eslint-disable svelte/no-navigation-without-resolve -->
  <a
    href={previousPath}
    class="bg-primary text-primary-foreground hover:bg-primary/90 mt-6 inline-flex items-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition-colors"
  >
    <ArrowLeft class="size-4" />
    {m.error_go_back()}
  </a>
  <!-- eslint-enable svelte/no-navigation-without-resolve -->
</div>
