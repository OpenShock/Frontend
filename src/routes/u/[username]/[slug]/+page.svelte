<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import { publicGetPublicShareBySlug, ResponseError } from '#lib/api/index.js';
  import type { PublicShareResponse } from '#lib/api/index.js';
  import { Link2Off } from '@lucide/svelte';
  import { page } from '$app/state';
  import { browser } from '$app/env';
  import { Container, EmptyState } from '@openshock/svelte-core/components';
  import PublicShareView from '#lib/components/public-share/PublicShareView.svelte';
  import { handleApiError } from '#lib/errorhandling/apiErrorHandling.js';
  import ShockerGridSkeleton from '#lib/components/loading/ShockerGridSkeleton.svelte';
  import { registerBreadcrumbs } from '#lib/state/breadcrumbs-state.svelte.js';
  import { registerPageTitle } from '#lib/state/page-title-state.svelte.js';
  import { profilePath } from '#lib/utils/public-share.js';

  let shareData = $state<PublicShareResponse | null>(null);
  // The server only renders the loading state, so the request runs in the browser alone.
  let request = $derived(
    browser
      ? load(page.params.username ?? '', page.params.slug ?? '')
      : new Promise<PublicShareResponse | null>(() => {})
  );

  registerPageTitle(() => shareData?.name);

  registerBreadcrumbs(() => {
    const username = shareData?.author.name ?? page.params.username ?? '';
    return [
      shareData?.author.profile
        ? { label: username, href: profilePath(username) }
        : { label: username },
      { label: shareData?.name ?? m.public_share_label() },
    ];
  });

  async function load(username: string, slug: string): Promise<PublicShareResponse | null> {
    try {
      shareData = (await publicGetPublicShareBySlug({ path: { username, slug } })).data;
      return shareData;
    } catch (error) {
      shareData = null;
      if (error instanceof ResponseError && error.response.status === 404) return null;
      await handleApiError(error);
      throw error;
    }
  }
</script>

<Container>
  {#await request}
    <ShockerGridSkeleton />
  {:then share}
    {#if share}
      {#key share.id}
        <PublicShareView {share} />
      {/key}
    {:else}
      <EmptyState
        icon={Link2Off}
        title={m.problem_share_link_not_found_title()}
        description={m.public_share_slug_not_found_desc()}
      />
    {/if}
  {:catch error}
    <p class="text-destructive">{error.message}</p>
  {/await}
</Container>
