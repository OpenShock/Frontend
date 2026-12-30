<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import { Copy, Ellipsis, User } from '@lucide/svelte';
  import { Container, EmptyState, PageError, PageHeader } from '@openshock/svelte-core/components';
  import ClassicControlModule from '#lib/components/ControlModules/ClassicControlModule.svelte';
  import LiveButton from '#lib/components/ControlModules/LiveButton.svelte';
  import LiveControlModule from '#lib/components/ControlModules/LiveControlModule.svelte';
  import ShockerCard from '#lib/components/ControlModules/ShockerCard.svelte';
  import * as Avatar from '@openshock/svelte-core/components/ui/avatar';
  import { Button } from '@openshock/svelte-core/components/ui/button';
  import * as DropdownMenu from '@openshock/svelte-core/components/ui/dropdown-menu';
  import { copyToClipboard } from '@openshock/svelte-core/utils';
  import { onlineHubs } from '#lib/state/hubs-state.svelte.js';
  import LoadedContent from '#lib/components/loading/LoadedContent.svelte';
  import { registerBreadcrumbs } from '#lib/state/breadcrumbs-state.svelte.js';
  import { ControlType } from '#lib/signalr/models/ControlType.js';
  import { getConnection } from '#lib/signalr/user.svelte.js';
  import { serializeControlMessages } from '#lib/signalr/serializers/Control.js';
  import {
    getLiveConnection,
    liveConnections,
    LiveConnectionState,
    registerHubShockers,
  } from '#lib/state/live-control-state.svelte.js';
  import { sharedHubsState, refreshSharedHubs } from '#lib/state/shared-hubs-state.svelte.js';
  import { onMount } from 'svelte';
  import SharedShockersSkeleton from './shared-shockers-skeleton.svelte';

  registerBreadcrumbs(() => [{ label: m.shared_shockers_title() }]);

  function load() {
    // Reported by the store, and shown through `sharedHubsState.failed`.
    refreshSharedHubs().catch(() => {});
  }
  onMount(load);

  const hasSharedShockers = $derived(sharedHubsState.value.length > 0);

  function sharedCtrl(id: string, type: ControlType, intensity: number, duration: number) {
    const conn = getConnection();
    if (conn) serializeControlMessages(conn, [{ id, type, intensity, duration }]);
  }

  // Register each hub's shockers with the live-control state store
  $effect(() => {
    const currentDeviceIds: string[] = [];
    for (const owner of sharedHubsState.value) {
      for (const device of owner.devices) {
        currentDeviceIds.push(device.id);
        registerHubShockers(
          device.id,
          device.shockers
            .filter((s) => s.permissions.live)
            .map((s) => ({ id: s.id, isPaused: s.isPaused }))
        );
      }
    }
    for (const [deviceId, conn] of liveConnections) {
      if (!currentDeviceIds.includes(deviceId)) {
        conn.disconnect();
        liveConnections.delete(deviceId);
      }
    }
  });
</script>

<Container>
  <PageHeader title={m.shared_shockers_title()} subtitle={m.shared_shockers_subtitle()} />

  {#if !sharedHubsState.loaded && sharedHubsState.failed}
    <PageError message={m.shared_shockers_load_failed()} onRetry={load} />
  {:else if !sharedHubsState.loaded}
    <SharedShockersSkeleton />
  {:else}
    <LoadedContent>
      {#if !hasSharedShockers}
        <EmptyState
          icon={User}
          title={m.shared_shockers_empty_title()}
          description={m.shared_shockers_empty_desc()}
        />
      {:else}
        <div class="flex w-full flex-col gap-5">
          {#each sharedHubsState.value as owner (owner.id)}
            {@const totalShockers = owner.devices.reduce((acc, d) => acc + d.shockers.length, 0)}
            <!-- Owner Section -->
            <section class="bg-muted/40 flex flex-col gap-3 rounded-lg p-2 sm:p-3">
              <!-- Owner Header -->
              <div class="flex items-center gap-3 px-1">
                <Avatar.Root class="h-9 w-9">
                  <Avatar.Image src={owner.image} alt={owner.name} />
                  <Avatar.Fallback>
                    <User size={18} />
                  </Avatar.Fallback>
                </Avatar.Root>
                <div class="min-w-0">
                  <h2 class="truncate text-lg font-semibold">{owner.name}</h2>
                  <p class="text-muted-foreground text-xs">
                    {m.shockers_count({ count: totalShockers })}
                  </p>
                </div>
              </div>

              <!-- Shockers across all of this owner's hubs -->
              <div
                class="bg-background/60 flex flex-wrap justify-center gap-3 rounded-md p-2 sm:justify-start"
              >
                {#each owner.devices as device (device.id)}
                  {@const hubOnline = onlineHubs.get(device.id)?.isOnline ?? false}
                  {#each device.shockers as shocker (shocker.id)}
                    {@const liveConn = getLiveConnection(device.id)}
                    {@const liveState = liveConn?.getShockerState(shocker.id)}
                    {@const isShockerLiveActive =
                      (liveState?.isLive ?? false) &&
                      liveConn?.state === LiveConnectionState.Connected}
                    <ShockerCard
                      name={shocker.name}
                      hubName={device.name}
                      {hubOnline}
                      showHubBadge
                      isPaused={shocker.isPaused}
                    >
                      {#snippet live()}
                        {#if shocker.permissions.live}
                          <LiveButton hubId={device.id} shockerId={shocker.id} compact />
                        {/if}
                      {/snippet}
                      {#snippet menu()}
                        <DropdownMenu.Root>
                          <DropdownMenu.Trigger>
                            {#snippet child({ props })}
                              <Button
                                {...props}
                                variant="ghost"
                                size="icon"
                                class="relative size-8 p-0"
                              >
                                <span class="sr-only">{m.common_open_menu()}</span>
                                <Ellipsis class="size-4" />
                              </Button>
                            {/snippet}
                          </DropdownMenu.Trigger>
                          <DropdownMenu.Content>
                            <DropdownMenu.Label>{m.shocker_label()}</DropdownMenu.Label>
                            <DropdownMenu.Group>
                              <DropdownMenu.Item
                                class="cursor-pointer"
                                onclick={() => copyToClipboard(shocker.id, m.common_id_copied())}
                              >
                                <Copy class="size-4" />
                                {m.common_copy_id()}
                              </DropdownMenu.Item>
                            </DropdownMenu.Group>
                          </DropdownMenu.Content>
                        </DropdownMenu.Root>
                      {/snippet}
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
                          isPaused={shocker.isPaused}
                          limits={shocker.limits}
                          permissions={shocker.permissions}
                          ctrl={sharedCtrl}
                        />
                      {/if}
                    </ShockerCard>
                  {/each}
                {/each}
              </div>
            </section>
          {/each}
        </div>
      {/if}
    </LoadedContent>
  {/if}
</Container>
