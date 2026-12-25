<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import { ControlDurationProps, ControlIntensityProps } from '#lib/constants/ControlConstants.js';
  import type { CatalogShocker } from '#lib/dashboards/catalog.js';
  import { recallControl, rememberControl } from '#lib/dashboards/control-memory.js';
  import { ControlType } from '#lib/signalr/models/ControlType.js';
  import { type GroupControl, isHubOnline } from '#lib/dashboards/group-control.svelte.js';
  import { cn } from '@openshock/svelte-core/utils';
  import ActionButtons from './impl/ActionButtons.svelte';
  import CircleSlider from './impl/CircleSlider.svelte';
  import LivePanel from './impl/LivePanel.svelte';
  import type { GroupLive } from '#lib/dashboards/group-live.svelte.js';

  interface Props {
    shockers: CatalogShocker[];
    group: GroupControl;
    live: GroupLive;
    /** Where this control's intensity and duration are remembered. */
    memoryKey: string;
    disabled?: boolean;
  }

  let { shockers, group, live, memoryKey, disabled }: Props = $props();

  // svelte-ignore state_referenced_locally
  const remembered = recallControl(memoryKey);
  let intensity = $state(remembered.intensity);
  let duration = $state(remembered.duration);
  $effect(() => rememberControl(memoryKey, { intensity, duration }));

  // A button is only disabled when no ready shocker in the block allows that action.
  const disabledControls = $derived<Partial<Record<ControlType, boolean>>>({
    [ControlType.Sound]: !group.canSend(ControlType.Sound),
    [ControlType.Vibrate]: !group.canSend(ControlType.Vibrate),
    [ControlType.Shock]: !group.canSend(ControlType.Shock),
  });

  function statusOf(shocker: CatalogShocker): string {
    if (shocker.isPaused) return m.common_paused();
    if (group.connected && !isHubOnline(shocker))
      return `${shocker.hubName} · ${m.common_offline()}`;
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
        {#if group.connected && !shocker.isPaused && !isHubOnline(shocker)}
          <span class="bg-destructive size-1.5 shrink-0 rounded-full"></span>
          <span class="sr-only">{m.common_offline()}</span>
        {/if}
        {shocker.name}
      </span>
    {/each}
  </div>

  {#if live.active}
    <LivePanel
      liveState={live.lead}
      disabledTypes={live.disabledTypes}
      onRelease={live.release}
      compact
    />
  {:else}
    <div class="grid w-full grid-cols-2 place-items-center gap-2">
      <CircleSlider
        name={m.control_intensity()}
        bind:value={intensity}
        {...ControlIntensityProps}
      />
      <CircleSlider name={m.control_duration()} bind:value={duration} {...ControlDurationProps} />
    </div>

    <ActionButtons
      ctrl={(type) => group.send(type, intensity, duration)}
      {duration}
      {disabled}
      {disabledControls}
    />
  {/if}
</div>
