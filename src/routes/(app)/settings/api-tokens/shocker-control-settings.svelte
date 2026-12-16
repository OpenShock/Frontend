<script lang="ts" module>
  import { ControlLimitMode, type ShockerControlSettings } from '#lib/api/index.js';
  import { ControlDurationProps, ControlIntensityProps } from '#lib/constants/ControlConstants.js';

  // ControlIntensityProps is a percentage; ControlDurationProps is in seconds, but
  // shockerControl durations are in milliseconds, so convert at this boundary.
  export const intensityRange = ControlIntensityProps;
  export const durationRange = {
    min: Math.round(ControlDurationProps.min * 1000),
    max: Math.round(ControlDurationProps.max * 1000),
    step: Math.round(ControlDurationProps.step * 1000),
  };

  /** Permissive default used when creating a new token. */
  export function defaultShockerControl(): ShockerControlSettings {
    return {
      paused: false,
      intensity: { min: intensityRange.min, max: intensityRange.max, mode: ControlLimitMode.Clamp },
      duration: { min: durationRange.min, max: durationRange.max, mode: ControlLimitMode.Clamp },
    };
  }
</script>

<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import { Label } from '@openshock/svelte-core/components/ui/label';
  import { Slider } from '@openshock/svelte-core/components/ui/slider';
  import { Switch } from '@openshock/svelte-core/components/ui/switch';
  import * as ToggleGroup from '@openshock/svelte-core/components/ui/toggle-group';
  import * as Tooltip from '@openshock/svelte-core/components/ui/tooltip';

  interface Props {
    settings: ShockerControlSettings;
  }

  let { settings = $bindable() }: Props = $props();

  const modes = Object.values(ControlLimitMode);

  const modeLabels: Record<ControlLimitMode, () => string> = {
    [ControlLimitMode.Clamp]: m.token_mode_clamp,
    [ControlLimitMode.Lerp]: m.token_mode_lerp,
  };

  const modeDescriptions: Record<ControlLimitMode, () => string> = {
    [ControlLimitMode.Clamp]: m.token_mode_clamp_desc,
    [ControlLimitMode.Lerp]: m.token_mode_lerp_desc,
  };
</script>

{#snippet modeToggle(
  value: ControlLimitMode | null | undefined,
  set: (v: ControlLimitMode) => void
)}
  <div class="flex items-center gap-2">
    <span class="text-muted-foreground text-xs">{m.token_mode_label()}</span>
    <ToggleGroup.Root
      type="single"
      value={value ?? undefined}
      onValueChange={(v) => v && set(v as ControlLimitMode)}
      size="sm"
      variant="outline"
    >
      {#each modes as mode (mode)}
        <Tooltip.Root>
          <Tooltip.Trigger>
            {#snippet child({ props })}
              <ToggleGroup.Item {...props} class="cursor-pointer px-3 text-xs" value={mode}>
                {modeLabels[mode]()}
              </ToggleGroup.Item>
            {/snippet}
          </Tooltip.Trigger>
          <Tooltip.Content class="max-w-xs">{modeDescriptions[mode]()}</Tooltip.Content>
        </Tooltip.Root>
      {/each}
    </ToggleGroup.Root>
  </div>
{/snippet}

<div class="flex flex-col gap-5">
  <div class="space-y-3">
    <div class="flex items-baseline justify-between">
      <Label class="text-sm">{m.token_intensity_range()}</Label>
      <span class="font-mono text-sm tabular-nums">
        {settings.intensity.min}% – {settings.intensity.max}%
      </span>
    </div>
    <Slider
      type="multiple"
      value={[settings.intensity.min, settings.intensity.max]}
      onValueChange={(v) => {
        settings.intensity.min = v[0];
        settings.intensity.max = v[1];
      }}
      min={intensityRange.min}
      max={intensityRange.max}
      step={intensityRange.step}
    />
    {@render modeToggle(settings.intensity.mode, (v) => (settings.intensity.mode = v))}
  </div>

  <div class="space-y-3">
    <div class="flex items-baseline justify-between">
      <Label class="text-sm">{m.token_duration_range()}</Label>
      <span class="font-mono text-sm tabular-nums">
        {(settings.duration.min / 1000).toFixed(1)}s – {(settings.duration.max / 1000).toFixed(1)}s
      </span>
    </div>
    <Slider
      type="multiple"
      value={[settings.duration.min, settings.duration.max]}
      onValueChange={(v) => {
        settings.duration.min = v[0];
        settings.duration.max = v[1];
      }}
      min={durationRange.min}
      max={durationRange.max}
      step={durationRange.step}
    />
    {@render modeToggle(settings.duration.mode, (v) => (settings.duration.mode = v))}
  </div>

  <label class="flex cursor-pointer items-center justify-between gap-4 border-t pt-4">
    <div class="flex flex-col">
      <span class="text-sm font-medium">{m.common_paused()}</span>
      <span class="text-muted-foreground text-xs">{m.token_paused_desc()}</span>
    </div>
    <Switch bind:checked={settings.paused} />
  </label>
</div>
