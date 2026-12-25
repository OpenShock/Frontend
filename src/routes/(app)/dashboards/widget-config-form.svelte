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
  import {
    ChartColumn,
    Layers,
    LayoutGrid,
    Logs,
    Router,
    SlidersHorizontal,
    User,
    UserRound,
    Zap,
  } from '@lucide/svelte';
  import MultiSelectCombobox from '@openshock/svelte-core/components/multi-select-combobox/multi-select-combobox.svelte';
  import { Button } from '@openshock/svelte-core/components/ui/button';
  import { Field, FieldLabel } from '@openshock/svelte-core/components/ui/field';
  import { Input } from '@openshock/svelte-core/components/ui/input';
  import * as Select from '@openshock/svelte-core/components/ui/select';
  import * as Sheet from '@openshock/svelte-core/components/ui/sheet';
  import * as ToggleGroup from '@openshock/svelte-core/components/ui/toggle-group';
  import { cn } from '@openshock/svelte-core/utils';
  import type { CatalogShocker, ShockerCatalog } from '#lib/dashboards/catalog.js';
  import { defaultPreset, parsePresets } from '#lib/dashboards/presets.js';
  import PresetsEditor from './presets-editor.svelte';
  import type { WidgetSourceKind } from '#lib/dashboards/layout.js';

  interface Props {
    catalog: ShockerCatalog;
    /** The block to edit; left out for a new one. */
    initial?: WidgetConfig;
    onsubmit: (config: WidgetConfig) => void;
    oncancel: () => void;
  }

  let { catalog, initial, onsubmit, oncancel }: Props = $props();

  const titleId = $props.id();

  // The form edits its own copy; nothing is applied until Save.
  // svelte-ignore state_referenced_locally
  const init = initial;
  let kind = $state<WidgetSourceKind>(init?.source.kind ?? 'shocker');
  let shockerId = $state(init?.source.kind === 'shocker' ? init.source.shockerId : '');
  let groupIds = $state<string[]>(init?.source.kind === 'group' ? [...init.source.shockerIds] : []);
  let hubId = $state(init?.source.kind === 'hub' ? init.source.hubId : '');
  let ownerId = $state(init?.source.kind === 'owner' ? init.source.ownerId : '');
  let view = $state<WidgetView>(init?.view ?? 'control');
  let presets = $state<Preset[]>(
    init?.presets.length ? $state.snapshot(init.presets) : [defaultPreset()]
  );
  let mode = $state<WidgetMode>(init?.mode ?? 'combined');
  let title = $state(init?.title ?? '');

  // The API only has activity of the user's own shockers.
  const ownOnly = $derived(view === 'logs' || view === 'stats');

  const views: { value: WidgetView; label: () => string; Icon: typeof Zap }[] = [
    { value: 'control', label: () => m.dashboards_view_control(), Icon: SlidersHorizontal },
    { value: 'presets', label: () => m.dashboards_view_presets(), Icon: LayoutGrid },
    { value: 'logs', label: () => m.dashboards_view_logs(), Icon: Logs },
    { value: 'stats', label: () => m.dashboards_view_stats(), Icon: ChartColumn },
  ];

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
  const availableKinds = $derived(kinds.filter((k) => !ownOnly || k.value !== 'owner'));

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

  const source = $derived.by<WidgetSource | null>(() => {
    switch (kind) {
      case 'shocker':
        return shockerOptions.some((o) => o.value === shockerId) ? { kind, shockerId } : null;
      case 'group': {
        const ids = groupIds.filter((id) => shockerOptions.some((o) => o.value === id));
        return ids.length > 0 ? { kind, shockerIds: ids } : null;
      }
      case 'hub':
        return hubOptions.some((o) => o.value === hubId) ? { kind, hubId } : null;
      case 'owner':
        return catalog.owners.has(ownerId) ? { kind, ownerId } : null;
      case 'own':
        return { kind };
    }
  });

  function submit(event: SubmitEvent) {
    event.preventDefault();
    if (!source) return;
    onsubmit({
      title: title.trim() || null,
      source,
      view,
      mode,
      presets: view === 'presets' ? parsePresets($state.snapshot(presets)) : [],
    });
  }
</script>

<form onsubmit={submit} class="flex min-h-0 flex-1 flex-col">
  <Sheet.Header class="border-b pr-12">
    <Sheet.Title>
      {initial ? m.dashboards_block_dialog_edit_title() : m.dashboards_block_dialog_add_title()}
    </Sheet.Title>
    <Sheet.Description>{m.dashboards_block_dialog_desc()}</Sheet.Description>
  </Sheet.Header>

  <div class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
    <Field class="gap-2">
      <FieldLabel>{m.dashboards_block_view()}</FieldLabel>
      <ToggleGroup.Root
        type="single"
        variant="outline"
        class="grid w-full grid-cols-2"
        value={view}
        onValueChange={(v: string) => {
          if (v) selectView(v as WidgetView);
        }}
      >
        {#each views as v (v.value)}
          <ToggleGroup.Item value={v.value} class="cursor-pointer gap-1.5">
            <v.Icon class="size-4" />
            {v.label()}
          </ToggleGroup.Item>
        {/each}
      </ToggleGroup.Root>
    </Field>

    <Field class="gap-2">
      <FieldLabel>{m.dashboards_block_source()}</FieldLabel>
      <ToggleGroup.Root
        type="single"
        variant="outline"
        class="grid w-full grid-cols-2 sm:grid-cols-3"
        value={kind}
        onValueChange={(v: string) => {
          if (v) kind = v as WidgetSourceKind;
        }}
      >
        {#each availableKinds as k (k.value)}
          <ToggleGroup.Item value={k.value} class="cursor-pointer gap-1.5">
            <k.Icon class="size-4" />
            {k.label()}
          </ToggleGroup.Item>
        {/each}
      </ToggleGroup.Root>
    </Field>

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
        bind:selected={groupIds}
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

    {#if view === 'presets'}
      <Field class="gap-2">
        <FieldLabel>{m.dashboards_view_presets()}</FieldLabel>
        <PresetsEditor bind:presets />
      </Field>
    {/if}

    {#if view === 'control' && kind !== 'shocker'}
      <Field class="gap-2">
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

  <Sheet.Footer class="flex-row justify-end border-t">
    <Button type="button" variant="outline" onclick={oncancel}>{m.common_cancel()}</Button>
    <Button type="submit" disabled={!source}>
      {initial ? m.common_save() : m.dashboards_add_block()}
    </Button>
  </Sheet.Footer>
</form>
