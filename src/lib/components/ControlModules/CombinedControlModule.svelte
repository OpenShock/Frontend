<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import {
    ControlDurationDefault,
    ControlDurationProps,
    ControlIntensityDefault,
    ControlIntensityProps,
  } from '#lib/constants/ControlConstants.js';
  import { type CatalogShocker, clampToLimits } from '#lib/dashboards/catalog.js';
  import type { Control } from '#lib/signalr/models/Control.js';
  import { ControlType } from '#lib/signalr/models/ControlType.js';
  import { serializeControlMessages } from '#lib/signalr/serializers/Control.js';
  import { getConnection } from '#lib/signalr/user.svelte.js';
  import ActionButtons from './impl/ActionButtons.svelte';
  import CircleSlider from './impl/CircleSlider.svelte';

  interface Props {
    shockers: CatalogShocker[];
    disabled?: boolean;
  }

  let { shockers, disabled }: Props = $props();

  let intensity = $state(ControlIntensityDefault);
  let duration = $state(ControlDurationDefault);

  const ready = $derived(shockers.filter((s) => !s.isPaused));

  function permits(shocker: CatalogShocker, type: ControlType): boolean {
    switch (type) {
      case ControlType.Shock:
        return shocker.permissions.shock;
      case ControlType.Vibrate:
        return shocker.permissions.vibrate;
      case ControlType.Sound:
        return shocker.permissions.sound;
      default:
        return true;
    }
  }

  // A button is only disabled when no ready shocker in the block allows that action.
  const disabledControls = $derived<Partial<Record<ControlType, boolean>>>({
    [ControlType.Sound]: !ready.some((s) => permits(s, ControlType.Sound)),
    [ControlType.Vibrate]: !ready.some((s) => permits(s, ControlType.Vibrate)),
    [ControlType.Shock]: !ready.some((s) => permits(s, ControlType.Shock)),
  });

  function ctrl(type: ControlType) {
    const conn = getConnection();
    if (!conn) return;

    // Stop goes to every shocker that was sent something; other actions only to those allowed.
    const targets = type === ControlType.Stop ? ready : ready.filter((s) => permits(s, type));
    const controls: Control[] = targets.map((s) => ({
      id: s.id,
      type,
      ...clampToLimits(s, intensity, duration),
    }));
    if (controls.length > 0) serializeControlMessages(conn, controls);
  }
</script>

<div class="flex w-full flex-col items-center gap-2">
  <div class="text-muted-foreground flex w-full flex-wrap gap-1 text-[11px]">
    {#each shockers as shocker (shocker.id)}
      <span
        class="bg-muted rounded px-1.5 py-0.5 {shocker.isPaused ? 'line-through opacity-60' : ''}"
        title={shocker.isPaused ? m.common_paused() : shocker.hubName}
      >
        {shocker.name}
      </span>
    {/each}
  </div>

  <div class="grid w-full grid-cols-2 place-items-center gap-2">
    <CircleSlider name={m.control_intensity()} bind:value={intensity} {...ControlIntensityProps} />
    <CircleSlider name={m.control_duration()} bind:value={duration} {...ControlDurationProps} />
  </div>

  <ActionButtons {ctrl} {duration} disabled={disabled || ready.length === 0} {disabledControls} />

  <p class="text-muted-foreground text-center text-[11px]">
    {#if ready.length === 0}
      {m.dashboards_combined_none_ready()}
    {:else}
      {m.dashboards_combined_ready({ ready: ready.length, total: shockers.length })} ·
      {m.dashboards_combined_limits_note()}
    {/if}
  </p>
</div>
