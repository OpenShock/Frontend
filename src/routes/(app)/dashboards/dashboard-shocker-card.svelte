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
  import type { ControlType } from '#lib/signalr/models/ControlType.js';
  import { serializeControlMessages } from '#lib/signalr/serializers/Control.js';
  import { getConnection } from '#lib/signalr/user.svelte.js';
  import { onlineHubs, refreshOwnHubs } from '#lib/state/hubs-state.svelte.js';
  import { getLiveConnection, LiveConnectionState } from '#lib/state/live-control-state.svelte.js';

  interface Props {
    shocker: CatalogShocker;
    /** Title shown instead of the shocker name (single-shocker blocks with a custom title). */
    title?: string;
    disabled?: boolean;
    class?: string;
  }

  let { shocker, title, disabled = false, class: className }: Props = $props();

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
    const conn = getConnection();
    if (conn) serializeControlMessages(conn, [{ id, type, intensity, duration }]);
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
    <ShockerPauseButton shocker={shocker.own} />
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
    />
  {:else}
    <ClassicControlModule
      id={shocker.id}
      isPaused={shocker.isPaused}
      limits={shocker.limits}
      permissions={shocker.permissions}
      {ctrl}
      {disabled}
    />
  {/if}
</ShockerCard>
