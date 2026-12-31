<script lang="ts">
  import type {
    LiveDeviceConnection,
    LiveShockerState,
  } from '#lib/state/live-control-state.svelte.js';
  import LivePanel from './impl/LivePanel.svelte';

  interface Props {
    shockerId: string;
    liveState: LiveShockerState;
    connection: LiveDeviceConnection;
    maxIntensity?: number | null;
    compact?: boolean;
  }

  let { shockerId, liveState, connection, maxIntensity, compact }: Props = $props();
</script>

<LivePanel
  {liveState}
  {maxIntensity}
  {compact}
  onRelease={() => connection.sendFrame(shockerId, 0, liveState.type)}
/>
