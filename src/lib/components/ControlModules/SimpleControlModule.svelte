<script lang="ts">
  import type { ShockerResponse } from '#lib/api/index.js';
  import { getConnection } from '#lib/signalr/user.svelte.js';
  import { ControlType } from '#lib/signalr/models/ControlType.js';
  import { serializeControlMessages } from '#lib/signalr/serializers/Control.js';
  import { useShockerEvents } from '#lib/hooks/shocker-events.svelte.js';
  import { ControlDurationProps } from '#lib/constants/ControlConstants.js';
  import ActionButtons from './impl/ActionButtons.svelte';
  import LimitsDisplay from './impl/LimitsDisplay.svelte';

  interface Props {
    shocker: ShockerResponse;
    shockIntensity: number;
    vibrationIntensity: number;
    duration: number;
    disabled?: boolean;
  }

  let { shocker, shockIntensity, vibrationIntensity, duration, disabled }: Props = $props();

  const { active } = useShockerEvents(() => shocker.id);

  // The shared header sliders aren't per shocker, so clamp to this shocker's global limits.
  const maxIntensity = $derived(shocker.limits.intensity ?? 100);
  const maxDuration = $derived(
    shocker.limits.duration != null ? shocker.limits.duration / 1000 : ControlDurationProps.max
  );
  const hasLimits = $derived(shocker.limits.intensity != null || shocker.limits.duration != null);
  const clampedDuration = $derived(Math.min(duration, maxDuration));
  const disabledControls = $derived<Partial<Record<ControlType, boolean>>>({
    [ControlType.Sound]: !shocker.permissions.sound,
    [ControlType.Vibrate]: !shocker.permissions.vibrate,
    [ControlType.Shock]: !shocker.permissions.shock,
  });

  function ctrl(type: ControlType) {
    let intensity: number;
    switch (type) {
      case ControlType.Stop:
        intensity = 0;
        break;
      case ControlType.Shock:
        intensity = Math.min(shockIntensity, maxIntensity);
        break;
      case ControlType.Vibrate:
        intensity = Math.min(vibrationIntensity, maxIntensity);
        break;
      case ControlType.Sound:
        intensity = 0;
        break;
      default:
        return;
    }

    const conn = getConnection();
    if (!conn) return;
    serializeControlMessages(conn, [
      { id: shocker.id, type, intensity, duration: clampedDuration },
    ]);
  }
</script>

{#if hasLimits}
  <LimitsDisplay {maxIntensity} {maxDuration} />
{/if}

<!-- Buttons -->
<ActionButtons {ctrl} duration={clampedDuration} {active} {disabled} {disabledControls} />
