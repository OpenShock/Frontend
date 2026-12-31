<script lang="ts">
  import { shockerPauseShocker } from '#lib/api/index.js';
  import ClassicControlModule from '#lib/components/ControlModules/ClassicControlModule.svelte';
  import LiveButton from '#lib/components/ControlModules/LiveButton.svelte';
  import LiveControlModule from '#lib/components/ControlModules/LiveControlModule.svelte';
  import ShockerCard from '#lib/components/ControlModules/ShockerCard.svelte';
  import ShockerMenu from '#lib/components/ControlModules/impl/ShockerMenu.svelte';
  import ShockerPauseButton from '#lib/components/ControlModules/impl/ShockerPauseButton.svelte';
  import type { CatalogShocker } from '#lib/dashboards/catalog.js';
  import { handleApiError } from '#lib/errorhandling/apiErrorHandling.js';
  import { recallControl, rememberControl } from '#lib/dashboards/control-memory.js';
  import { ControlType } from '#lib/signalr/models/ControlType.js';
  import { useShockerEvents } from '#lib/hooks/shocker-events.svelte.js';
  import {
    canSendControls,
    sendControls,
    sendStop,
    stopBeforePause,
  } from '#lib/signalr/send-control.js';
  import { onlineHubs, refreshOwnHubs } from '#lib/state/hubs-state.svelte.js';
  import {
    getLiveConnection,
    LiveConnectionState,
    stopShockerLiveControl,
  } from '#lib/state/live-control-state.svelte.js';

  interface Props {
    shocker: CatalogShocker;
    /** Where this card's intensity and duration are remembered. */
    memoryKey: string;
    /** Title shown instead of the shocker name (single-shocker blocks with a custom title). */
    title?: string;
    disabled?: boolean;
    class?: string;
  }

  let { shocker, memoryKey, title, disabled = false, class: className }: Props = $props();

  // svelte-ignore state_referenced_locally
  const remembered = recallControl(memoryKey);
  let intensity = $state(remembered.intensity);
  let duration = $state(remembered.duration);
  $effect(() => rememberControl(memoryKey, { intensity, duration }));

  const events = useShockerEvents(() => shocker.id);

  const liveConn = $derived(getLiveConnection(shocker.hubId));
  const liveState = $derived(liveConn?.getShockerState(shocker.id));
  const isLiveActive = $derived(
    (liveState?.isLive ?? false) && liveConn?.state === LiveConnectionState.Connected
  );
  const hubOnline = $derived(onlineHubs.get(shocker.hubId)?.isOnline ?? false);
  // Own shockers allow live unless explicitly denied; shared ones only when granted.
  const canGoLive = $derived(
    shocker.own ? shocker.permissions.live !== false : !!shocker.permissions.live
  );
  const hubLabel = $derived(
    shocker.owner ? `${shocker.hubName} · ${shocker.owner.name}` : shocker.hubName
  );

  function ctrl(id: string, type: ControlType, intensity: number, duration: number) {
    if (type === ControlType.Stop) return sendStop([id]);
    return sendControls([{ id, type, intensity, duration }]);
  }

  /** A paused shocker refuses even Stop, so end what is running while that's still possible. */
  async function beforePause() {
    stopShockerLiveControl(shocker.hubId, shocker.id);
    if (events.active) await stopBeforePause(shocker.id);
  }

  async function resume() {
    try {
      await shockerPauseShocker({ path: { shockerId: shocker.id }, body: { pause: false } });
      await refreshOwnHubs();
    } catch (error) {
      await handleApiError(error);
    }
  }
</script>

{#snippet pauseButton()}
  {#if shocker.own}
    <ShockerPauseButton shocker={shocker.own} {beforePause} />
  {/if}
{/snippet}

{#snippet shockerMenu()}
  {#if shocker.own}
    <ShockerMenu shocker={shocker.own} />
  {/if}
{/snippet}

<ShockerCard
  name={title ?? shocker.name}
  hubName={hubLabel}
  {hubOnline}
  showHubBadge
  isPaused={shocker.isPaused}
  resume={shocker.own ? resume : undefined}
  pause={shocker.own ? pauseButton : undefined}
  menu={shocker.own ? shockerMenu : undefined}
  class={className}
>
  {#snippet live()}
    {#if canGoLive}
      <LiveButton hubId={shocker.hubId} shockerId={shocker.id} compact />
    {/if}
  {/snippet}
  {#if isLiveActive && liveState && liveConn}
    <LiveControlModule
      shockerId={shocker.id}
      {liveState}
      connection={liveConn}
      maxIntensity={shocker.limits.intensity}
      compact
    />
  {:else}
    <ClassicControlModule
      id={shocker.id}
      isPaused={shocker.isPaused}
      limits={shocker.limits}
      permissions={shocker.permissions}
      {ctrl}
      disabled={disabled || !canSendControls()}
      bind:intensity
      bind:duration
    />
  {/if}
</ShockerCard>
