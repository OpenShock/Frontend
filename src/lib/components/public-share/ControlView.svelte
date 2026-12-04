<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import { HubConnectionState } from '@microsoft/signalr';
  import type { PublicShareResponse, PublicShareShocker } from '#lib/api/index.js';
  import ClassicControlModule from '#lib/components/ControlModules/ClassicControlModule.svelte';
  import LiveControlModule from '#lib/components/ControlModules/LiveControlModule.svelte';
  import ShockerCard from '#lib/components/ControlModules/ShockerCard.svelte';
  import { getPauseReason } from '#lib/utils/index.js';
  import { PageHeader } from '@openshock/svelte-core/components';
  import * as Avatar from '@openshock/svelte-core/components/ui/avatar';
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
    /** Show who shared it, off when the page already shows the owner's profile. */
    showAuthor?: boolean;
    /** Offer the share link, off on the owner's profile page. */
    showShareLink?: boolean;
  }

  const {
    shareLinkRoot,
    guestName,
    unlockToken = null,
    onConnectionLost,
    showAuthor = true,
    showShareLink = true,
  }: Props = $props();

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

  let connected = $derived(shareLinkSignalr.getState() === HubConnectionState.Connected);
  let isOwner = $derived(userState.self?.id === shareLinkRoot.author.id);
  let editUrl = $derived(resolve(`shares/public/${shareLinkRoot.id}/edit`));
  let profileUrl = $derived(
    shareLinkRoot.author.profile ? resolve(profilePath(shareLinkRoot.author.name)) : undefined
  );

  const devices = $derived(shareLinkRoot.devices ?? []);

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

{#snippet shockerCard(shocker: PublicShareShocker, deviceId: string)}
  {@const liveConn = getLiveConnection(deviceId)}
  {@const liveState = liveConn?.getShockerState(shocker.id)}
  {@const isShockerLiveActive =
    (liveState?.isLive ?? false) && liveConn?.state === LiveConnectionState.Connected}
  <ShockerCard
    name={shocker.name}
    isPaused={shocker.paused !== 0}
    pauseReason={getPauseReason(shocker.paused)}
    class="w-full"
  >
    {#if isShockerLiveActive && liveState && liveConn}
      <LiveControlModule
        shockerId={shocker.id}
        {liveState}
        connection={liveConn}
        maxIntensity={shocker.limits?.intensity}
      />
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
{/snippet}

<PageHeader title={shareLinkRoot.name}>
  <span
    class={[
      'flex items-center gap-1.5 px-2 text-sm',
      connected ? 'text-success' : 'text-destructive',
    ]}
  >
    <span class="size-2 rounded-full bg-current"></span>
    {shareLinkSignalr.getState()}
  </span>
  {#if showAuthor}
    <Button variant="ghost" size="sm" href={profileUrl} title={m.common_shared_by()}>
      <Avatar.Root class="size-5">
        <Avatar.Image src={shareLinkRoot.author.image} alt={m.common_user_avatar()} />
        <Avatar.Fallback class="text-[10px]">
          {shareLinkRoot.author.name.charAt(0)}
        </Avatar.Fallback>
      </Avatar.Root>
      {shareLinkRoot.author.name}
    </Button>
  {/if}
  {#if showShareLink}
    <ShareLinkInput
      class="h-8 w-80 max-w-full py-0"
      path={publicSharePath(shareLinkRoot)}
      intro={isOwner}
    />
  {/if}
  {#if isOwner}
    <Button variant="secondary" size="sm" href={editUrl}>
      <Pencil class="size-4" />{m.common_edit()}
    </Button>
  {/if}
</PageHeader>

{#if devices.length > 1}
  <div class="flex w-full flex-col gap-6">
    {#each devices as device (device.id)}
      <div class="flex w-full flex-col gap-3">
        <div class="flex items-center gap-2">
          <span class="text-lg font-semibold">{device.name}</span>
          <span class="text-muted-foreground text-xs">
            {m.shockers_count({ count: device.shockers.length })}
          </span>
        </div>
        <div class="grid w-full grid-cols-[repeat(auto-fill,minmax(20rem,1fr))] gap-4">
          {#each device.shockers as shocker (shocker.id)}
            {@render shockerCard(shocker, device.id)}
          {/each}
        </div>
      </div>
    {/each}
  </div>
{:else}
  <div class="grid w-full grid-cols-[repeat(auto-fill,minmax(20rem,1fr))] gap-4">
    {#each devices[0]?.shockers ?? [] as shocker (shocker.id)}
      {@render shockerCard(shocker, devices[0].id)}
    {/each}
  </div>
{/if}
