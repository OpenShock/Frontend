<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import type { PublicShareResponse } from '#lib/api/index.js';
  import { CircleUser, LogIn, Undo2 } from '@lucide/svelte';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { Button } from '@openshock/svelte-core/components/ui/button';
  import * as Card from '@openshock/svelte-core/components/ui/card';
  import { Input } from '@openshock/svelte-core/components/ui/input';
  import { userState } from '#lib/state/user-state.svelte.js';
  import { profilePath } from '#lib/utils/public-share.js';
  import AuthorProfileCard from './AuthorProfileCard.svelte';
  import ControlView from './ControlView.svelte';

  interface Props {
    share: PublicShareResponse;
    /** Show the owner's profile above the entry card, off when the page already shows it. */
    showAuthorProfile?: boolean;
  }

  let { share, showAuthorProfile = true }: Props = $props();

  // Page is reactive and query parameters can change
  let loginUrl = $derived(
    resolve(`login?redirect=${encodeURIComponent(page.url.pathname + page.url.search)}`)
  );

  let enterAsGuestClicked = $state(false);
  let guestName = $state<string | null>(null);
  let enteredAsGuest = $state(false);
  let entered = $derived(enteredAsGuest || userState.self !== null);
</script>

{#if entered}
  <ControlView shareLinkRoot={share} {guestName} />
{:else}
  <div class="flex h-full w-full flex-col items-center justify-center gap-4 p-4">
    {#if showAuthorProfile && share.author.profile}
      <AuthorProfileCard
        class="max-w-sm"
        user={share.author}
        profile={share.author.profile}
        href={resolve(profilePath(share.author.name))}
      />
    {/if}
    <Card.Root class="w-full max-w-sm">
      <Card.Header class="text-center">
        <Card.Title class="text-xl"><h1>{share.name}</h1></Card.Title>
        <Card.Description>{m.public_share_view_desc()}</Card.Description>
      </Card.Header>
      <Card.Content class="flex flex-col gap-2">
        {#if enterAsGuestClicked}
          <Input placeholder={m.public_share_view_guest_name()} bind:value={guestName} />
          <span class="flex gap-2">
            <Button class="grow" variant="outline" onclick={() => (enterAsGuestClicked = false)}>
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
