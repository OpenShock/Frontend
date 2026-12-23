<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import { publicGetPublicShare, publicUnlockPublicShare, ResponseError } from '#lib/api/index.js';
  import type { PublicShareResponse } from '#lib/api/index.js';
  import { CircleUser, LockKeyhole, LogIn, Undo2 } from '@lucide/svelte';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { Button } from '@openshock/svelte-core/components/ui/button';
  import * as Card from '@openshock/svelte-core/components/ui/card';
  import { Input } from '@openshock/svelte-core/components/ui/input';
  import { Spinner } from '@openshock/svelte-core/components/ui/spinner';
  import { handleApiError } from '#lib/errorhandling/apiErrorHandling.js';
  import { userState } from '#lib/state/user-state.svelte.js';
  import { profilePath } from '#lib/utils/public-share.js';
  import {
    clearUnlockToken,
    getUnlockToken,
    setUnlockToken,
    unlockHeaders,
  } from '#lib/utils/public-share-unlock.js';
  import { onMount, untrack } from 'svelte';
  import AuthorProfileCard from './AuthorProfileCard.svelte';
  import ControlView from './ControlView.svelte';
  import ShockerGridSkeleton from '#lib/components/loading/ShockerGridSkeleton.svelte';
  import LoadedContent from '#lib/components/loading/LoadedContent.svelte';

  interface Props {
    share: PublicShareResponse;
    /** Show the owner and share link, off when embedded on the owner's profile page. */
    showAuthorProfile?: boolean;
  }

  let { share, showAuthorProfile = true }: Props = $props();

  let current = $state(untrack(() => share));
  let unlockToken = $state(untrack(() => getUnlockToken(share.id)));
  // A token from earlier in this tab is tried before asking for the password
  let checkingStoredToken = $state(untrack(() => share.passwordRequired && unlockToken !== null));

  let password = $state('');
  let unlocking = $state(false);
  let passwordError = $state<string | null>(null);
  let accessLost = $state(false);
  let refreshing = false;

  // Page is reactive and query parameters can change
  let loginUrl = $derived(
    resolve(`login?redirect=${encodeURIComponent(page.url.pathname + page.url.search)}`)
  );

  let enterAsGuestClicked = $state(false);
  let guestName = $state<string | null>(null);
  let enteredAsGuest = $state(false);
  let entered = $derived(!current.passwordRequired && (enteredAsGuest || userState.self !== null));

  async function refresh() {
    const response = await publicGetPublicShare({
      path: { publicShareId: current.id },
      headers: unlockHeaders(unlockToken),
    });
    current = response.data;
    if (current.passwordRequired && unlockToken) {
      clearUnlockToken(current.id);
      unlockToken = null;
    }
  }

  async function unlock(event: SubmitEvent) {
    event.preventDefault();
    if (unlocking || !password) return;
    unlocking = true;
    passwordError = null;
    try {
      const { token } = await publicUnlockPublicShare({
        path: { publicShareId: current.id },
        body: { password },
      });
      setUnlockToken(current.id, token);
      unlockToken = token;
      password = '';
      accessLost = false;
      await refresh();
    } catch (error) {
      if (error instanceof ResponseError && error.response.status === 401) {
        passwordError = m.problem_share_link_password_incorrect_title();
      } else {
        await handleApiError(error);
      }
    } finally {
      unlocking = false;
    }
  }

  /** The hub dropped us: if a password was set or changed, go back to the password prompt. */
  async function onConnectionLost() {
    if (refreshing) return;
    refreshing = true;
    try {
      await refresh();
      if (current.passwordRequired) accessLost = true;
    } catch {
      // Offline or the share is gone; the control view shows the connection state
    } finally {
      refreshing = false;
    }
  }

  onMount(() => {
    if (!checkingStoredToken) return;
    refresh()
      .catch(handleApiError)
      .finally(() => (checkingStoredToken = false));
  });
</script>

{#if checkingStoredToken}
  <ShockerGridSkeleton />
{:else}
  <LoadedContent>
    {#if entered}
      <ControlView
        shareLinkRoot={current}
        {guestName}
        {unlockToken}
        {onConnectionLost}
        showAuthor={showAuthorProfile}
        showShareLink={showAuthorProfile}
      />
    {:else}
      <div class="flex w-full flex-1 flex-col items-center justify-center gap-4">
        {#if showAuthorProfile && current.author.profile}
          <AuthorProfileCard
            class="max-w-sm"
            user={current.author}
            profile={current.author.profile}
            href={resolve(profilePath(current.author.name))}
          />
        {/if}
        <Card.Root class="w-full max-w-sm">
          <Card.Header class="text-center">
            <Card.Title class="text-xl"><h1>{current.name}</h1></Card.Title>
            <Card.Description>
              {current.passwordRequired
                ? m.public_share_password_desc()
                : m.public_share_view_desc()}
            </Card.Description>
          </Card.Header>
          <Card.Content class="flex flex-col gap-2">
            {#if current.passwordRequired}
              {#if accessLost}
                <p class="text-muted-foreground text-center text-sm">
                  {m.public_share_password_changed()}
                </p>
              {/if}
              <form class="flex flex-col gap-2" onsubmit={unlock}>
                <Input
                  type="password"
                  autocomplete="off"
                  placeholder={m.public_share_password_placeholder()}
                  aria-label={m.public_share_password_label()}
                  aria-invalid={passwordError !== null}
                  bind:value={password}
                />
                {#if passwordError}
                  <p class="text-destructive text-xs">{passwordError}</p>
                {/if}
                <Button type="submit" variant="outline" disabled={unlocking || !password}>
                  {#if unlocking}<Spinner class="size-4" />{:else}<LockKeyhole />{/if}
                  {m.public_share_password_unlock()}
                </Button>
              </form>
            {:else if enterAsGuestClicked}
              <Input placeholder={m.public_share_view_guest_name()} bind:value={guestName} />
              <span class="flex gap-2">
                <Button
                  class="grow"
                  variant="outline"
                  onclick={() => (enterAsGuestClicked = false)}
                >
                  <Undo2 />{m.common_back()}
                </Button>

                <Button
                  class="grow"
                  variant="outline"
                  disabled={!guestName}
                  onclick={() => (enteredAsGuest = true)}
                >
                  <LogIn />{m.public_share_view_enter()}
                </Button>
              </span>
            {:else}
              <Button variant="outline" onclick={() => (enterAsGuestClicked = true)}>
                <CircleUser />{m.public_share_view_enter_guest()}
              </Button>

              <Button variant="outline" href={loginUrl}><LogIn />{m.public_share_login()}</Button>
            {/if}
          </Card.Content>
        </Card.Root>
      </div>
    {/if}
  </LoadedContent>
{/if}
