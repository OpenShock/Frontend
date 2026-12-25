<script lang="ts">
  import type { GroupControl } from '#lib/dashboards/group-control.svelte.js';
  import type { Preset } from '#lib/dashboards/presets.js';
  import { controlTypeLabel } from '#lib/i18n/control-type.js';
  import { m } from '#lib/paraglide/messages.js';
  import { ControlType } from '#lib/signalr/models/ControlType.js';
  import { stopAllState } from '#lib/state/stop-all-state.svelte.js';
  import { Volume2, Waves, Zap } from '@lucide/svelte';
  import { Button } from '@openshock/svelte-core/components/ui/button';
  import { onDestroy } from 'svelte';

  interface Props {
    group: GroupControl;
    presets: Preset[];
    disabled?: boolean;
  }

  let { group, presets, disabled }: Props = $props();

  const icons = { Vibrate: Waves, Shock: Zap, Sound: Volume2 };

  let running = $state<Preset | null>(null);
  let timer: ReturnType<typeof setTimeout> | undefined;

  function clear() {
    clearTimeout(timer);
    running = null;
  }

  /** Pressing the running preset again stops it, like the normal control buttons. */
  function press(preset: Preset) {
    const stopping = running === preset;
    const type = stopping ? ControlType.Stop : ControlType[preset.type];
    if (!group.send(type, preset.intensity, preset.duration)) return;
    clear();
    if (stopping) return;
    running = preset;
    timer = setTimeout(clear, preset.duration * 1000);
  }

  $effect(() => {
    if (stopAllState.count > 0) clear();
  });
  onDestroy(() => clearTimeout(timer));

  const detail = (p: Preset) =>
    p.type === 'Sound'
      ? m.dashboards_preset_label_sound({ type: controlTypeLabel(p.type), duration: p.duration })
      : m.dashboards_preset_label({
          type: controlTypeLabel(p.type),
          intensity: p.intensity,
          duration: p.duration,
        });
</script>

<div class="grid w-full grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-2">
  {#each presets as preset, i (i)}
    {@const Icon = icons[preset.type]}
    <Button
      variant={running === preset ? 'default' : 'secondary'}
      class="h-auto min-h-12 flex-col gap-0.5 py-2 whitespace-normal"
      aria-pressed={running === preset}
      disabled={running !== preset && (disabled || !group.canSend(ControlType[preset.type]))}
      onclick={() => press(preset)}
    >
      <span class="flex items-center gap-1.5">
        <Icon class="size-4" />
        {preset.name ?? detail(preset)}
      </span>
      {#if preset.name}
        <span class="text-[11px] font-normal opacity-70">{detail(preset)}</span>
      {/if}
    </Button>
  {/each}
</div>
