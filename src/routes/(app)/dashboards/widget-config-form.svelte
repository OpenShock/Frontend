<script lang="ts" module>
  import type { WidgetMode, WidgetSource, WidgetView } from '#lib/dashboards/layout.js';
  import type { Preset } from '#lib/dashboards/presets.js';

  export interface WidgetConfig {
    title: string | null;
    source: WidgetSource;
    view: WidgetView;
    mode: WidgetMode;
    presets: Preset[];
  }
</script>

<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import { Layers, Router, User, UserRound, Zap } from '@lucide/svelte';
  import MultiSelectCombobox from '@openshock/svelte-core/components/multi-select-combobox/multi-select-combobox.svelte';
  import { Field, FieldLabel } from '@openshock/svelte-core/components/ui/field';
  import { Input } from '@openshock/svelte-core/components/ui/input';
  import * as Select from '@openshock/svelte-core/components/ui/select';
  import * as ToggleGroup from '@openshock/svelte-core/components/ui/toggle-group';
  import { cn } from '@openshock/svelte-core/utils';
  import type { CatalogShocker, ShockerCatalog } from '#lib/dashboards/catalog.js';
  import { defaultPreset, parsePresets } from '#lib/dashboards/presets.js';
  import { untrack } from 'svelte';
  import { appear, expand } from './panel-transitions.js';
  import PresetsEditor from './presets-editor.svelte';
  import { widgetViews } from './widget-views.js';
  import type { WidgetSourceKind } from '#lib/dashboards/layout.js';

  interface Props {
    catalog: ShockerCatalog;
    widget: WidgetConfig;
    /**
     * Changes when the form has to show the block anew: another one was selected, or this one was
     * changed from elsewhere. The form stays, so only what differs between two blocks moves.
     */
    version: string;
    onchange: (config: WidgetConfig) => void;
  }

  let { catalog, widget, version, onchange }: Props = $props();

  const titleId = $props.id();

  // The form keeps its own copy, where a source can be chosen before what to use of it.
  let kind = $state<WidgetSourceKind>('own');
  let shockerId = $state('');
  let groupIds = $state<string[]>([]);
  let hubId = $state('');
  let ownerId = $state('');
  let view = $state<WidgetView>('control');
  let presets = $state<Preset[]>([]);
  let mode = $state<WidgetMode>('combined');
  let title = $state('');
  let root = $state<HTMLElement>();

  // The API only has activity of the user's own shockers.
  const ownOnly = $derived(view === 'activity' || view === 'logs' || view === 'stats');

  function selectView(next: WidgetView) {
    view = next;
    // Activity is usually wanted for everything; a source that can't be used has to change anyway.
    if (ownOnly && (kind === 'owner' || !source)) kind = 'own';
  }

  function shockerLabel(s: CatalogShocker) {
    const hub = s.owner ? `${s.hubName} · ${s.owner.name}` : s.hubName;
    return m.dashboards_shocker_option({ name: s.name, hub });
  }

  const shockerOptions = $derived(
    [...catalog.shockers.values()]
      .filter((s) => !ownOnly || !s.owner)
      // Own shockers first, then shared ones grouped by owner.
      .sort(
        (a, b) =>
          Number(!!a.owner) - Number(!!b.owner) ||
          (a.owner?.name ?? '').localeCompare(b.owner?.name ?? '') ||
          a.hubName.localeCompare(b.hubName) ||
          a.name.localeCompare(b.name)
      )
      .map((s) => ({ value: s.id, label: shockerLabel(s) }))
  );

  const hubOptions = $derived(
    [...catalog.hubs.values()]
      .filter((h) => !ownOnly || !h.owner)
      .sort((a, b) => Number(!!a.owner) - Number(!!b.owner) || a.name.localeCompare(b.name))
      .map((h) => ({
        value: h.id,
        label: h.owner ? m.dashboards_hub_shared_by({ hub: h.name, owner: h.owner.name }) : h.name,
      }))
  );

  const ownerOptions = $derived(
    [...catalog.owners.values()]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((o) => ({ value: o.id, label: o.name }))
  );

  const kinds: { value: WidgetSourceKind; label: () => string; Icon: typeof Zap }[] = [
    { value: 'shocker', label: () => m.dashboards_source_shocker(), Icon: Zap },
    { value: 'group', label: () => m.dashboards_source_group(), Icon: Layers },
    { value: 'hub', label: () => m.dashboards_source_hub(), Icon: Router },
    { value: 'own', label: () => m.dashboards_source_own(), Icon: UserRound },
    { value: 'owner', label: () => m.dashboards_source_owner(), Icon: User },
  ];

  const modes: { value: WidgetMode; label: () => string; desc: () => string }[] = [
    {
      value: 'combined',
      label: () => m.dashboards_mode_combined(),
      desc: () => m.dashboards_mode_combined_desc(),
    },
    {
      value: 'individual',
      label: () => m.dashboards_mode_individual(),
      desc: () => m.dashboards_mode_individual_desc(),
    },
    {
      value: 'both',
      label: () => m.dashboards_mode_both(),
      desc: () => m.dashboards_mode_both_desc(),
    },
  ];

  /**
   * Shockers and hubs that aren't known right now stay in the block; only picking something else
   * replaces them. Known ones have to be among the options, as logs and stats need own shockers.
   */
  const usableShocker = (id: string) =>
    !!id && (!catalog.shockers.has(id) || shockerOptions.some((o) => o.value === id));

  const source = $derived.by<WidgetSource | null>(() => {
    switch (kind) {
      case 'shocker':
        return usableShocker(shockerId) ? { kind, shockerId } : null;
      case 'group': {
        const ids = groupIds.filter(usableShocker);
        return ids.length > 0 ? { kind, shockerIds: ids } : null;
      }
      case 'hub':
        return hubId && (!catalog.hubs.has(hubId) || hubOptions.some((o) => o.value === hubId))
          ? { kind, hubId }
          : null;
      case 'owner':
        return ownerId ? { kind, ownerId } : null;
      case 'own':
        return { kind };
    }
  });

  // While nothing is picked for a newly chosen source, the block keeps the one it had.
  let usedSource: WidgetSource = { kind: 'own' };

  function currentConfig(): WidgetConfig {
    if (source) usedSource = source;
    return {
      title: title.trim() || null,
      source: usedSource,
      view,
      mode,
      presets: view === 'presets' ? parsePresets($state.snapshot(presets)) : [],
    };
  }

  // Every change is applied right away. Opening a block must not count as a change.
  let applied = '';

  function load(from: WidgetConfig) {
    // Handling a clicked block keeps the focus here, and a field must not go on editing the next.
    if (root?.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    const { source: s } = from;
    kind = s.kind;
    shockerId = s.kind === 'shocker' ? s.shockerId : '';
    groupIds = s.kind === 'group' ? [...s.shockerIds] : [];
    hubId = s.kind === 'hub' ? s.hubId : '';
    ownerId = s.kind === 'owner' ? s.ownerId : '';
    view = from.view;
    mode = from.mode;
    title = from.title ?? '';
    presets = from.presets.length ? from.presets.map((p) => ({ ...p })) : [defaultPreset()];
    usedSource = s;
    applied = JSON.stringify(currentConfig());
  }

  let loaded = untrack(() => version);
  untrack(() => load(widget));
  // Before the effect below, which would otherwise take the new values for changes.
  $effect.pre(() => {
    if (version === loaded) return;
    loaded = version;
    untrack(() => load(widget));
  });

  $effect(() => {
    const config = currentConfig();
    const next = JSON.stringify(config);
    if (next === applied) return;
    applied = next;
    untrack(() => onchange(config));
  });
</script>

<!-- Spaced by padding instead of a gap, so parts that slide away take their spacing with them. -->
<div bind:this={root} class="flex flex-col">
  <Field class="gap-2 pb-4">
    <FieldLabel>{m.dashboards_block_view()}</FieldLabel>
    <ToggleGroup.Root
      type="single"
      variant="outline"
      spacing={2}
      class="grid w-full grid-cols-2"
      value={view}
      onValueChange={(v: string) => {
        if (v) selectView(v as WidgetView);
      }}
    >
      {#each widgetViews as v (v.value)}
        <ToggleGroup.Item value={v.value} class="cursor-pointer gap-1.5 last:odd:col-span-2">
          <v.Icon class="size-4" />
          {v.label()}
        </ToggleGroup.Item>
      {/each}
    </ToggleGroup.Root>
  </Field>

  <Field class="gap-2 pb-4">
    <FieldLabel>{m.dashboards_block_source()}</FieldLabel>
    <ToggleGroup.Root
      type="single"
      variant="outline"
      spacing={2}
      class="grid w-full grid-cols-2"
      value={kind}
      onValueChange={(v: string) => {
        if (v) kind = v as WidgetSourceKind;
      }}
    >
      {#each kinds as k (k.value)}
        <ToggleGroup.Item
          value={k.value}
          class="cursor-pointer gap-1.5 last:odd:col-span-2"
          disabled={ownOnly && k.value === 'owner'}
        >
          <k.Icon class="size-4" />
          {k.label()}
        </ToggleGroup.Item>
      {/each}
    </ToggleGroup.Root>
  </Field>

  {#key kind}
    <div class="mb-4 min-h-10" in:appear>
      {#if kind === 'shocker'}
        <Select.Root type="single" bind:value={shockerId}>
          <Select.Trigger class="w-full">
            <span class="truncate">
              {shockerOptions.find((o) => o.value === shockerId)?.label ??
                m.dashboards_select_shocker()}
            </span>
          </Select.Trigger>
          <Select.Content>
            {#each shockerOptions as option (option.value)}
              <Select.Item value={option.value} label={option.label}>{option.label}</Select.Item>
            {/each}
          </Select.Content>
        </Select.Root>
      {:else if kind === 'group'}
        <MultiSelectCombobox
          bind:selected={
            () => groupIds, (ids) => (groupIds = ids.filter((id) => catalog.shockers.has(id)))
          }
          options={shockerOptions}
          placeholder={m.dashboards_select_shockers()}
          noMatchText={m.dashboards_no_match()}
        />
      {:else if kind === 'hub'}
        <Select.Root type="single" bind:value={hubId}>
          <Select.Trigger class="w-full">
            <span class="truncate">
              {hubOptions.find((o) => o.value === hubId)?.label ?? m.dashboards_select_hub()}
            </span>
          </Select.Trigger>
          <Select.Content>
            {#each hubOptions as option (option.value)}
              <Select.Item value={option.value} label={option.label}>{option.label}</Select.Item>
            {/each}
          </Select.Content>
        </Select.Root>
      {:else if kind === 'own'}
        <p class="text-muted-foreground text-sm">{m.dashboards_own_desc()}</p>
      {:else if ownerOptions.length === 0}
        <p class="text-muted-foreground text-sm">{m.dashboards_no_shared_owners()}</p>
      {:else}
        <Select.Root type="single" bind:value={ownerId}>
          <Select.Trigger class="w-full">
            <span class="truncate">
              {ownerOptions.find((o) => o.value === ownerId)?.label ?? m.dashboards_select_owner()}
            </span>
          </Select.Trigger>
          <Select.Content>
            {#each ownerOptions as option (option.value)}
              <Select.Item value={option.value} label={option.label}>{option.label}</Select.Item>
            {/each}
          </Select.Content>
        </Select.Root>
      {/if}
    </div>
  {/key}

  {#if view === 'presets'}
    <div transition:expand>
      <Field class="gap-2 pb-4">
        <FieldLabel>{m.dashboards_view_presets()}</FieldLabel>
        <PresetsEditor bind:presets />
      </Field>
    </div>
  {/if}

  {#if view === 'control' && kind !== 'shocker'}
    <div transition:expand>
      <Field class="gap-2 pb-4">
        <FieldLabel>{m.dashboards_block_mode()}</FieldLabel>
        <div class="grid gap-2" role="radiogroup">
          {#each modes as option (option.value)}
            <button
              type="button"
              role="radio"
              aria-checked={mode === option.value}
              class={cn(
                'hover:bg-muted/60 flex cursor-pointer flex-col gap-0.5 rounded-md border p-2 text-left transition-colors',
                mode === option.value && 'border-primary bg-primary/10 hover:bg-primary/10'
              )}
              onclick={() => (mode = option.value)}
            >
              <span class="text-sm font-medium">{option.label()}</span>
              <span class="text-muted-foreground text-xs">{option.desc()}</span>
            </button>
          {/each}
        </div>
      </Field>
    </div>
  {/if}

  <Field class="gap-2">
    <FieldLabel for={titleId}>{m.dashboards_block_title()}</FieldLabel>
    <Input
      id={titleId}
      bind:value={title}
      placeholder={m.dashboards_block_title_placeholder()}
      maxlength={64}
      autocomplete="off"
    />
  </Field>
</div>
