<script lang="ts">
  import { ControlDurationProps, ControlIntensityProps } from '#lib/constants/ControlConstants.js';
  import {
    MAX_PRESETS,
    PRESET_NAME_MAX_LENGTH,
    PRESET_TYPES,
    type Preset,
    type PresetType,
    defaultPreset,
    parsePreset,
  } from '#lib/dashboards/presets.js';
  import { controlTypeLabel } from '#lib/i18n/control-type.js';
  import { m } from '#lib/paraglide/messages.js';
  import { Plus, Trash2 } from '@lucide/svelte';
  import { expand } from './panel-transitions.js';
  import { Button } from '@openshock/svelte-core/components/ui/button';
  import { Input } from '@openshock/svelte-core/components/ui/input';
  import * as Select from '@openshock/svelte-core/components/ui/select';

  interface Props {
    /** Edited in place. Values may be out of range or empty while typing. */
    presets: Preset[];
  }

  let { presets = $bindable() }: Props = $props();

  /** Shows the values that are really used once a field is left. */
  function normalize(preset: Preset) {
    Object.assign(preset, parsePreset(preset));
  }

  function add() {
    // Presets in a block are usually variations of each other.
    presets.push({ ...(presets.at(-1) ?? defaultPreset()), name: null });
  }
</script>

<div class="flex flex-col">
  <!-- Keyed by position, so switching between blocks only adds or removes the difference. -->
  {#each presets as preset, i (i)}
    <div class="pb-2" transition:expand>
      <div class="flex flex-wrap items-center gap-2 rounded-md border p-2">
        <Select.Root
          type="single"
          value={preset.type}
          onValueChange={(v: string) => (preset.type = v as PresetType)}
        >
          <Select.Trigger class="w-28" aria-label={m.dashboards_preset_type()}>
            {controlTypeLabel(preset.type)}
          </Select.Trigger>
          <Select.Content>
            {#each PRESET_TYPES as type (type)}
              <Select.Item value={type} label={controlTypeLabel(type)}>
                {controlTypeLabel(type)}
              </Select.Item>
            {/each}
          </Select.Content>
        </Select.Root>
        {#if preset.type !== 'Sound'}
          <label class="text-muted-foreground flex items-center gap-1 text-sm">
            <Input
              type="number"
              class="text-foreground w-18"
              bind:value={preset.intensity}
              {...ControlIntensityProps}
              onchange={() => normalize(preset)}
              aria-label={m.control_intensity()}
            />%
          </label>
        {/if}
        <label class="text-muted-foreground flex items-center gap-1 text-sm">
          <!-- `step="any"`: the browser counts steps from the minimum of 0.3 and would call others invalid. -->
          <Input
            type="number"
            class="text-foreground w-18"
            bind:value={preset.duration}
            min={ControlDurationProps.min}
            max={ControlDurationProps.max}
            step="any"
            onchange={() => normalize(preset)}
            aria-label={m.control_duration()}
          />s
        </label>
        <div class="flex w-full items-center gap-2">
          <Input
            class="flex-1"
            bind:value={() => preset.name ?? '', (v) => (preset.name = v || null)}
            maxlength={PRESET_NAME_MAX_LENGTH}
            placeholder={m.dashboards_preset_name()}
            aria-label={m.dashboards_preset_name()}
            autocomplete="off"
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={m.dashboards_preset_remove()}
            title={m.dashboards_preset_remove()}
            disabled={presets.length === 1}
            onclick={() => presets.splice(i, 1)}
          >
            <Trash2 class="size-4" />
          </Button>
        </div>
      </div>
    </div>
  {/each}
  <Button
    type="button"
    variant="outline"
    size="sm"
    class="self-start"
    disabled={presets.length >= MAX_PRESETS}
    onclick={add}
  >
    <Plus class="size-4" />
    {m.dashboards_preset_add()}
  </Button>
</div>
