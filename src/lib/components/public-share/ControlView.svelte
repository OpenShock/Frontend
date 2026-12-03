<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import { HubConnectionState } from '@microsoft/signalr';
  import type { PublicShareResponse } from '#lib/api/index.js';
  import ClassicControlModule from '#lib/components/ControlModules/ClassicControlModule.svelte';
  import LiveControlModule from '#lib/components/ControlModules/LiveControlModule.svelte';
  import ShockerCard from '#lib/components/ControlModules/ShockerCard.svelte';
  import { getPauseReason } from '#lib/utils/index.js';
  import * as Avatar from '@openshock/svelte-core/components/ui/avatar';
  import * as Tooltip from '@openshock/svelte-core/components/ui/tooltip';
  import { ShareLinkSignalr } from '#lib/signalr/sharelink.svelte.js';
  import type { Control } from '#lib/signalr/models/Control.js';
  import { ControlType } from '#lib/signalr/models/ControlType.js';
  import {
    getLiveConnection,
    liveConnections,
    LiveConnectionState,
    registerHubShockers,
  } from '#lib/state/live-control-state.svelte.js';
  import { onMount, untrack } from 'svelte';
  import ShareLinkInput from '#lib/components/ShareLinkInput.svelte';
  import { profilePath, publicSharePath } from '#lib/utils/public-share.js';
  import { Button } from '@openshock/svelte-core/components/ui/button';
  import { Pencil } from '@lucide/svelte';
  import { userState } from '#lib/state/user-state.svelte.js';
  import { resolve } from '$app/paths';

  interface Props {
    shareLinkRoot: PublicShareResponse;
    guestName: string | null;
    unlockToken?: string | null;
    onConnectionLost?: () => void;
  }

  const { shareLinkRoot, guestName, unlockToken = null, onConnectionLost }: Props = $props();

  const shareLinkSignalr = untrack(
    () => new ShareLinkSignalr(shareLinkRoot.id, guestName, unlockToken, onConnectionLost)
  );

  onMount(() => {
    shareLinkSignalr.initializeSignalR();

    return () => {
      shareLinkSignalr.destroySignalR();
    };
  });

  function control(control: Control) {
    shareLinkSignalr.control([control]);
  }

  function publicCtrl(id: string, type: ControlType, intensity: number, duration: number) {
    control({
      id,
      type,
      intensity: Math.round(intensity),
      duration: Math.round(duration * 1000),
    });
  }

  let editUrl = $derived(resolve(`shares/public/${shareLinkRoot.id}/edit`));
  let profileUrl = $derived(
    shareLinkRoot.author.profile ? resolve(profilePath(shareLinkRoot.author.name)) : undefined
  );

  // Flatten devices+shockers while keeping the deviceId
  const flatShockers = $derived(
    (shareLinkRoot.devices ?? []).flatMap((device) =>
      device.shockers.map((shocker) => ({ shocker, deviceId: device.id }))
    )
  );

  // Register each hub's shockers with the live-control state store
  $effect(() => {
    const currentDeviceIds: string[] = [];
    for (const device of shareLinkRoot.devices ?? []) {
      currentDeviceIds.push(device.id);
      registerHubShockers(
        device.id,
        device.shockers
          .filter((s) => s.permissions.live)
          .map((s) => ({ id: s.id, isPaused: s.paused !== 0 }))
      );
    }
    for (const [deviceId, conn] of liveConnections) {
      if (!currentDeviceIds.includes(deviceId)) {
        conn.disconnect();
        liveConnections.delete(deviceId);
      }
    }
  });
</script>

<div class="flex w-full min-w-0 flex-col gap-8 p-5 lg:gap-15">
  <div class="flex flex-col gap-4 lg:grid lg:grid-cols-3 lg:items-center">
    <div class="flex min-w-0 flex-col">
      <h1 class="text-2xl font-bold break-words">
        {m.public_share_edit_title({ name: shareLinkRoot.name })}
      </h1>
      <p
        class={shareLinkSignalr.getState() === HubConnectionState.Connected
          ? 'text-success'
          : 'text-destructive'}
      >
        {shareLinkSignalr.getState()}
      </p>
    </div>

    <div class="flex min-w-0 items-center">
      <ShareLinkInput path={publicSharePath(shareLinkRoot)} />
    </div>

    <div class="flex flex-wrap items-center gap-4 lg:justify-end">
      {#if userState.self?.id === shareLinkRoot.author.id}
        <Button variant="outline" href={editUrl}><Pencil /> {m.common_edit()}</Button>
      {/if}

      <Tooltip.Root>
        <Tooltip.Trigger>
          <svelte:element
            this={profileUrl ? 'a' : 'span'}
            href={profileUrl}
            class={[
              'outline-muted-foreground/50 flex flex-row items-center rounded-md px-4 py-2 outline-1',
              profileUrl && 'hover:bg-accent transition-colors',
            ]}
          >
            <Avatar.Root class="h-10 w-10">
              <Avatar.Image src={shareLinkRoot.author.image} alt={m.common_user_avatar()} />
              <Avatar.Fallback>
                {shareLinkRoot.author.name.charAt(0)}
              </Avatar.Fallback>
            </Avatar.Root>
            <span class="ml-4 flex flex-col">
              <span>{shareLinkRoot.author.name}</span>
              {#if shareLinkRoot.author.profile?.pronouns}
                <span class="text-muted-foreground text-xs">
                  {shareLinkRoot.author.profile.pronouns}
                </span>
              {/if}
            </span>
          </svelte:element>
        </Tooltip.Trigger>
        <Tooltip.Content>
          <p>{m.common_shared_by()}</p>
        </Tooltip.Content>
      </Tooltip.Root>
    </div>
  </div>

  <div class="flex flex-row flex-wrap justify-center gap-5">
    {#each flatShockers as { shocker, deviceId } (shocker.id)}
      {@const liveConn = getLiveConnection(deviceId)}
      {@const liveState = liveConn?.getShockerState(shocker.id)}
      {@const isShockerLiveActive =
        (liveState?.isLive ?? false) && liveConn?.state === LiveConnectionState.Connected}
      <ShockerCard
        name={shocker.name}
        isPaused={shocker.paused !== 0}
        pauseReason={getPauseReason(shocker.paused)}
      >
        {#if isShockerLiveActive && liveState && liveConn}
          <LiveControlModule shockerId={shocker.id} {liveState} connection={liveConn} />
        {:else}
          <ClassicControlModule
            id={shocker.id}
            isPaused={shocker.paused !== 0}
            limits={shocker.limits}
            permissions={shocker.permissions}
            ctrl={publicCtrl}
          />
        {/if}
      </ShockerCard>
    {/each}
  </div>
</div>
