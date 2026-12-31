<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import {
    LiveConnectionState,
    getLiveConnection,
    setHubLiveControl,
    toggleShockerLiveControl,
  } from '#lib/state/live-control-state.svelte.js';
  import LiveToggle from './impl/LiveToggle.svelte';

  interface Props {
    hubId: string;
    shockerId: string;
    compact?: boolean;
  }

  let { hubId, shockerId, compact = false }: Props = $props();

  let connection = $derived(getLiveConnection(hubId));
  let liveState = $derived(connection?.getShockerState(shockerId));

  let isLive = $derived(liveState?.isLive ?? false);
  let isPaused = $derived(liveState?.isPaused ?? false);
  let hubIsLive = $derived(
    connection ? [...connection.shockers.values()].some((s) => s.isLive) : false
  );
  let isActive = $derived(isLive && connection?.state === LiveConnectionState.Connected);
  let isConnecting = $derived(isLive && connection?.state === LiveConnectionState.Connecting);
  let isDisabled = $derived(isPaused && !isLive);

  function onClick(event: MouseEvent) {
    if (event.ctrlKey || event.metaKey) {
      setHubLiveControl(hubId, !hubIsLive);
    } else {
      toggleShockerLiveControl(hubId, shockerId);
    }
  }
</script>

<div class="flex items-center gap-1.5 {compact ? '' : 'mb-1'}">
  <LiveToggle active={isActive} connecting={isConnecting} disabled={isDisabled} onclick={onClick}>
    <div class="flex flex-col gap-0.5 text-xs">
      <span>
        {#if isActive}
          {m.live_tooltip_active({
            gateway: connection?.gateway ?? '',
            country: connection?.country ?? '',
            latency: connection?.latency ?? 0,
          })}
        {:else if isConnecting}
          {m.live_tooltip_connecting()}
        {:else}
          {m.live_tooltip_connect()}
        {/if}
      </span>
      <span class="text-muted-foreground">
        {hubIsLive ? m.live_tooltip_hub_stop() : m.live_tooltip_hub_start()}
      </span>
    </div>
  </LiveToggle>
  {#if isActive && connection && !compact}
    <span class="text-muted-foreground text-[10px]">
      {connection.gateway} ({connection.country}), {connection.latency}ms
    </span>
  {/if}
</div>
