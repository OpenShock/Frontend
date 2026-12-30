<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import { publicGetPublicShare, publicGetUserProfile, ResponseError } from '#lib/api/index.js';
  import type { PublicShareResponse, PublicUserProfileResponse } from '#lib/api/index.js';
  import { RotateCw, UserX } from '@lucide/svelte';
  import { page } from '$app/state';
  import { browser } from '$app/env';
  import { Container, EmptyState } from '@openshock/svelte-core/components';
  import { Button } from '@openshock/svelte-core/components/ui/button';
  import AuthorProfileCard from '#lib/components/public-share/AuthorProfileCard.svelte';
  import PublicShareView from '#lib/components/public-share/PublicShareView.svelte';
  import { handleApiError } from '#lib/errorhandling/apiErrorHandling.js';
  import ShareLinkInput from '#lib/components/ShareLinkInput.svelte';
  import { userState } from '#lib/state/user-state.svelte.js';
  import { profilePath } from '#lib/utils/public-share.js';
  import { profileTitle } from '#lib/metadata.js';
  import CardsSkeleton from '#lib/components/loading/CardsSkeleton.svelte';
  import LoadedContent from '#lib/components/loading/LoadedContent.svelte';
  import { registerBreadcrumbs } from '#lib/state/breadcrumbs-state.svelte.js';
  import { registerPageTitle } from '#lib/state/page-title-state.svelte.js';

  type ShareState =
    { status: 'none' } | { status: 'loaded'; share: PublicShareResponse } | { status: 'failed' };

  type Loaded = { response: PublicUserProfileResponse; share: ShareState } | null;

  let loaded = $state<Loaded>(null);
  let attempt = $state(0);
  // The server only renders the loading state, so the request runs in the browser alone.
  let request = $derived.by(() => {
    void attempt;
    if (!browser) return new Promise<Loaded>(() => {});
    return load(page.params.username ?? '');
  });

  registerBreadcrumbs(() => [{ label: loaded?.response.user.name ?? page.params.username ?? '' }]);
  registerPageTitle(() =>
    loaded ? profileTitle(loaded.response.user.name, loaded.response.profile.pronouns) : undefined
  );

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

<Container>
  {#await request}
    <CardsSkeleton />
  {:then result}
    <LoadedContent>
      {#if result}
        <AuthorProfileCard user={result.response.user} profile={result.response.profile}>
          {#if userState.self?.id === result.response.user.id}
            <ShareLinkInput class="max-w-md" path={profilePath(result.response.user.name)} />
          {/if}
        </AuthorProfileCard>
        {#if result.share.status === 'loaded'}
          {#key result.share.share.id}
            <PublicShareView share={result.share.share} showAuthorProfile={false} />
          {/key}
        {:else if result.share.status === 'failed'}
          <div class="flex w-full flex-col items-center gap-2 p-6">
            <p class="text-destructive text-sm">{m.public_profile_share_failed()}</p>
            <Button variant="outline" onclick={() => attempt++}>
              <RotateCw />{m.common_retry()}
            </Button>
          </div>
        {:else}
          <p class="text-muted-foreground w-full p-6 text-center text-sm">
            {m.public_profile_no_default_share({ name: result.response.user.name })}
          </p>
        {/if}
      {:else}
        <EmptyState
          icon={UserX}
          title={m.public_profile_not_found_title()}
          description={m.public_profile_not_found_desc()}
        />
      {/if}
    </LoadedContent>
  {:catch error}
    <p class="text-destructive">{error.message}</p>
  {/await}
</Container>
