<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import { publicGetPublicShare } from '#lib/api/index.js';
  import type { PublicShareResponse } from '#lib/api/index.js';
  import { page } from '$app/state';
  import { browser } from '$app/env';
  import { Container } from '@openshock/svelte-core/components';
  import PublicShareView from '#lib/components/public-share/PublicShareView.svelte';
  import { handleApiError } from '#lib/errorhandling/apiErrorHandling.js';
  import ShockerGridSkeleton from '#lib/components/loading/ShockerGridSkeleton.svelte';
  import { registerBreadcrumbs } from '#lib/state/breadcrumbs-state.svelte.js';
  import { registerPageTitle } from '#lib/state/page-title-state.svelte.js';

  let shareData = $state<PublicShareResponse | null>(null);
  // The server only renders the loading state, so the request runs in the browser alone.
  let details = $state<Promise<PublicShareResponse>>(
    browser ? getShareDetails() : new Promise(() => {})
  );

  registerPageTitle(() => shareData?.name);

  registerBreadcrumbs(() => [
    { label: m.sidebar_public_shares(), href: 'shares/public' },
    { label: shareData?.name ?? m.public_share_label() },
  ]);

  async function getShareDetails(): Promise<PublicShareResponse> {
    const publicShareId = page.params.shareId;
    if (!publicShareId) {
      throw new Error('Share ID is missing from the URL parameters.');
    }

    try {
      const response = (await publicGetPublicShare({ path: { publicShareId } })).data;
      shareData = response;
      return response;
    } catch (error) {
      handleApiError(error);
      throw error;
    }
  }
</script>

<Container>
  {#await details}
    <ShockerGridSkeleton />
  {:then share}
    {#key share.id}
      <PublicShareView {share} />
    {/key}
  {:catch error}
    <p class="text-destructive">{error.message}</p>
  {/await}
</Container>
