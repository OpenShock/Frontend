<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import { publicGetPublicShare, publicGetUserProfile, ResponseError } from '#lib/api/index.js';
  import type { PublicShareResponse, PublicUserProfileResponse } from '#lib/api/index.js';
  import { RotateCw, UserX } from '@lucide/svelte';
  import { page } from '$app/state';
  import { EmptyState, PageLoading } from '@openshock/svelte-core/components';
  import { Button } from '@openshock/svelte-core/components/ui/button';
  import AuthorProfileCard from '#lib/components/public-share/AuthorProfileCard.svelte';
  import PublicShareView from '#lib/components/public-share/PublicShareView.svelte';
  import { handleApiError } from '#lib/errorhandling/apiErrorHandling.js';
  import { registerBreadcrumbs } from '#lib/state/breadcrumbs-state.svelte.js';

  type ShareState =
    { status: 'none' } | { status: 'loaded'; share: PublicShareResponse } | { status: 'failed' };

  type Loaded = { response: PublicUserProfileResponse; share: ShareState } | null;

  let loaded = $state<Loaded>(null);
  let attempt = $state(0);
  let request = $derived.by(() => {
    void attempt;
    return load(page.params.username ?? '');
  });

  registerBreadcrumbs(() => [{ label: loaded?.response.user.name ?? page.params.username ?? '' }]);

  function isNotFound(error: unknown) {
    return error instanceof ResponseError && error.response.status === 404;
  }

  async function load(username: string): Promise<Loaded> {
    let response: PublicUserProfileResponse;
    try {
      response = await publicGetUserProfile({ path: { username } });
    } catch (error) {
      loaded = null;
      if (isNotFound(error)) return null;
      await handleApiError(error);
      throw error;
    }

    let share: ShareState = { status: 'none' };
    if (response.defaultPublicShare) {
      try {
        share = {
          status: 'loaded',
          share: (
            await publicGetPublicShare({ path: { publicShareId: response.defaultPublicShare.id } })
          ).data,
        };
      } catch (error) {
        if (!isNotFound(error)) {
          share = { status: 'failed' };
          await handleApiError(error);
        }
      }
    }

    loaded = { response, share };
    return loaded;
  }
</script>

{#await request}
  <PageLoading />
{:then result}
  {#if result}
    <div class="flex w-full flex-col items-center gap-2 pt-6">
      <AuthorProfileCard
        class="max-w-2xl"
        user={result.response.user}
        profile={result.response.profile}
      />
      {#if result.share.status === 'loaded'}
        {#key result.share.share.id}
          <PublicShareView share={result.share.share} showAuthorProfile={false} />
        {/key}
      {:else if result.share.status === 'failed'}
        <div class="flex flex-col items-center gap-2 p-6">
          <p class="text-destructive text-sm">{m.public_profile_share_failed()}</p>
          <Button variant="outline" onclick={() => attempt++}>
            <RotateCw />{m.common_retry()}
          </Button>
        </div>
      {:else}
        <p class="text-muted-foreground p-6 text-sm">
          {m.public_profile_no_default_share({ name: result.response.user.name })}
        </p>
      {/if}
    </div>
  {:else}
    <EmptyState
      icon={UserX}
      title={m.public_profile_not_found_title()}
      description={m.public_profile_not_found_desc()}
    />
  {/if}
{:catch error}
  <p class="text-destructive p-6">{error.message}</p>
{/await}
