<script lang="ts">
  import { Signal, Timer } from '@lucide/svelte';
  import type { ShockerResponse } from '#lib/api/index.js';
  import {
    ControlDurationDefault,
    ControlDurationProps,
    ControlIntensityDefault,
    ControlIntensityProps,
  } from '#lib/constants/ControlConstants.js';
  import { getConnection } from '#lib/signalr/user.svelte.js';
  import { ControlType } from '#lib/signalr/models/ControlType.js';
  import { serializeControlMessages } from '#lib/signalr/serializers/Control.js';
  import { formatDurationSeconds } from '@openshock/svelte-core/utils';
  import { useShockerEvents } from '#lib/hooks/shocker-events.svelte.js';
  import ActionButtons from './impl/ActionButtons.svelte';

  interface Props {
    shocker: ShockerResponse;
    disabled?: boolean;
  }

  let { shocker, disabled }: Props = $props();

  let intensity = $state(ControlIntensityDefault);
  let duration = $state(ControlDurationDefault);
  const { active } = useShockerEvents(() => shocker.id);

  // Global shocker limits cap the owner's own controls too.
  const maxIntensity = $derived(shocker.limits.intensity ?? ControlIntensityProps.max);
  const maxDuration = $derived(
    shocker.limits.duration != null ? shocker.limits.duration / 1000 : ControlDurationProps.max
  );
  const clampedIntensity = $derived(Math.min(intensity, maxIntensity));
  const clampedDuration = $derived(Math.min(duration, maxDuration));
  const disabledControls = $derived<Partial<Record<ControlType, boolean>>>({
    [ControlType.Sound]: !shocker.permissions.sound,
    [ControlType.Vibrate]: !shocker.permissions.vibrate,
    [ControlType.Shock]: !shocker.permissions.shock,
  });

  function ctrl(type: ControlType) {
    const conn = getConnection();
    if (!conn) return;
    serializeControlMessages(conn, [
      { id: shocker.id, type, intensity: clampedIntensity, duration: clampedDuration },
    ]);
  }
</script>

<!-- Sliders -->
<div class="grid grid-cols-[24px_128px_40px] items-center gap-1 text-center">
  <Signal />
  <input type="range" bind:value={intensity} {...ControlIntensityProps} max={maxIntensity} />
  <p>{clampedIntensity}%</p>
  <Timer />
  <input type="range" bind:value={duration} {...ControlDurationProps} max={maxDuration} />
  <p>{formatDurationSeconds(clampedDuration)}</p>
</div>
<!-- Buttons -->
<ActionButtons {ctrl} duration={clampedDuration} {active} {disabled} {disabledControls} />
