<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import { ControlDurationProps, ControlIntensityProps } from '#lib/constants/ControlConstants.js';
  import { type CatalogShocker, clampToLimits } from '#lib/dashboards/catalog.js';
  import { recallControl, rememberControl } from '#lib/dashboards/control-memory.js';
  import { ControlType } from '#lib/signalr/models/ControlType.js';
  import { canSendControls, sendControls, sendStop } from '#lib/signalr/send-control.js';
  import { onlineHubs } from '#lib/state/hubs-state.svelte.js';
  import { cn } from '@openshock/svelte-core/utils';
  import ActionButtons from './impl/ActionButtons.svelte';
  import CircleSlider from './impl/CircleSlider.svelte';

  interface Props {
    shockers: CatalogShocker[];
    /** Where this control's intensity and duration are remembered. */
    memoryKey: string;
    disabled?: boolean;
  }

  let { shockers, memoryKey, disabled }: Props = $props();

  // svelte-ignore state_referenced_locally
  const remembered = recallControl(memoryKey);
  let intensity = $state(remembered.intensity);
  let duration = $state(remembered.duration);
  $effect(() => rememberControl(memoryKey, { intensity, duration }));

  const connected = $derived(canSendControls());
  const isOnline = (s: CatalogShocker) => onlineHubs.get(s.hubId)?.isOnline ?? false;

  const ready = $derived(shockers.filter((s) => !s.isPaused && isOnline(s)));
  const pausedCount = $derived(shockers.filter((s) => s.isPaused).length);
  const offlineCount = $derived(shockers.length - ready.length - pausedCount);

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

  function ctrl(type: ControlType): boolean {
    // Whatever changed since the command was sent, Stop is attempted for every shocker.
    if (type === ControlType.Stop) return sendStop(shockers.map((s) => s.id));

    // Paused shockers must be left out: the server rejects the whole batch if one is included.
    const targets = ready.filter((s) => permits(s, type));
    if (targets.length === 0) return false;
    return sendControls(
      targets.map((s) => ({ id: s.id, type, ...clampToLimits(s, intensity, duration) }))
    );
  }

  function statusOf(shocker: CatalogShocker): string {
    if (shocker.isPaused) return m.common_paused();
    if (connected && !isOnline(shocker)) return `${shocker.hubName} · ${m.common_offline()}`;
    return shocker.hubName;
  }
</script>

<div class="flex w-full flex-col items-center gap-2">
  <div class="text-muted-foreground flex w-full flex-wrap gap-1 text-[11px]">
    {#each shockers as shocker (shocker.id)}
      <span
        class={cn(
          'bg-muted flex items-center gap-1 rounded px-1.5 py-0.5',
          shocker.isPaused && 'line-through opacity-60'
        )}
        title={statusOf(shocker)}
      >
        {#if connected && !shocker.isPaused && !isOnline(shocker)}
          <span class="bg-destructive size-1.5 shrink-0 rounded-full"></span>
          <span class="sr-only">{m.common_offline()}</span>
        {/if}
        {shocker.name}
      </span>
    {/each}
  </div>

  <div class="grid w-full grid-cols-2 place-items-center gap-2">
    <CircleSlider name={m.control_intensity()} bind:value={intensity} {...ControlIntensityProps} />
    <CircleSlider name={m.control_duration()} bind:value={duration} {...ControlDurationProps} />
  </div>

  <ActionButtons
    {ctrl}
    {duration}
    disabled={disabled || !connected || ready.length === 0}
    {disabledControls}
  />

  <p class="text-muted-foreground text-center text-[11px]">
    {#if !connected}
      <span class="text-destructive">{m.dashboards_not_connected()}</span>
    {:else}
      {m.dashboards_combined_ready({ ready: ready.length, total: shockers.length })}
      {#if pausedCount > 0}· {m.dashboards_combined_paused({ count: pausedCount })}{/if}
      {#if offlineCount > 0}· {m.dashboards_combined_offline({ count: offlineCount })}{/if}
      {#if ready.length > 0}· {m.dashboards_combined_limits_note()}{/if}
    {/if}
  </p>
</div>
