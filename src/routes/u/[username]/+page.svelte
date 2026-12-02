<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import { publicGetPublicShare, publicGetUserProfile, ResponseError } from '#lib/api/index.js';
  import type { PublicShareResponse, PublicUserProfileResponse } from '#lib/api/index.js';
  import { UserX } from '@lucide/svelte';
  import { page } from '$app/state';
  import { EmptyState, PageLoading } from '@openshock/svelte-core/components';
  import AuthorProfileCard from '#lib/components/public-share/AuthorProfileCard.svelte';
  import PublicShareView from '#lib/components/public-share/PublicShareView.svelte';
  import { handleApiError } from '#lib/errorhandling/apiErrorHandling.js';
  import { registerBreadcrumbs } from '#lib/state/breadcrumbs-state.svelte.js';

  type Loaded = { response: PublicUserProfileResponse; share: PublicShareResponse | null } | null;

  let loaded = $state<Loaded>(null);
  let request = $derived(load(page.params.username ?? ''));

  registerBreadcrumbs(() => [{ label: loaded?.response.user.name ?? page.params.username ?? '' }]);

  function isNotFound(error: unknown) {
    return error instanceof ResponseError && error.response.status === 404;
  }

  async function load(username: string): Promise<Loaded> {
    let response: PublicUserProfileResponse;
    try {
      response = await publicGetUserProfile({ path: { username } });
    } catch (error) {
      if (isNotFound(error)) return null;
      await handleApiError(error);
      throw error;
    }

    let share: PublicShareResponse | null = null;
    if (response.defaultPublicShare) {
      try {
        share = (
          await publicGetPublicShare({ path: { publicShareId: response.defaultPublicShare.id } })
        ).data;
      } catch (error) {
        if (!isNotFound(error)) await handleApiError(error);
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
      {#if result.share}
        <PublicShareView share={result.share} showAuthorProfile={false} />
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
