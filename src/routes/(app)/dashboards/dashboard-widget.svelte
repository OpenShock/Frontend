<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import { CircleAlert, GripVertical, Settings2, Trash2 } from '@lucide/svelte';
  import { Button } from '@openshock/svelte-core/components/ui/button';
  import { cn } from '@openshock/svelte-core/utils';
  import CombinedControlModule from '#lib/components/ControlModules/CombinedControlModule.svelte';
  import { type ShockerCatalog, resolveSource } from '#lib/dashboards/catalog.js';
  import { controlKey } from '#lib/dashboards/control-memory.js';
  import type { Widget } from '#lib/dashboards/layout.js';
  import DashboardShockerCard from './dashboard-shocker-card.svelte';

  interface Props {
    widget: Widget;
    catalog: ShockerCatalog;
    editing: boolean;
    /** Hubs or shares failed to load, so a missing source may well still exist. */
    incomplete: boolean;
    /** Whether blocks can be dragged (false on narrow screens). */
    draggable: boolean;
    onDragStart?: (event: PointerEvent) => void;
    onResizeStart?: (event: PointerEvent) => void;
    onConfigure: () => void;
    onRemove: () => void;
  }

  let {
    widget,
    catalog,
    editing,
    incomplete,
    draggable,
    onDragStart,
    onResizeStart,
    onConfigure,
    onRemove,
  }: Props = $props();

  const resolved = $derived(resolveSource(widget.source, catalog));

  const title = $derived.by(() => {
    if (widget.title) return widget.title;
    switch (widget.source.kind) {
      case 'shocker':
      case 'hub':
        return resolved.name ?? m.common_unknown();
      case 'group':
        return m.dashboards_group_title({ count: resolved.shockers.length });
      case 'owner':
        return m.dashboards_owner_title({ name: resolved.name ?? m.common_unknown() });
    }
  });

  const isSingle = $derived(widget.source.kind === 'shocker');
  const showCombined = $derived(!isSingle && widget.mode !== 'individual');
  const showIndividual = $derived(!isSingle && widget.mode !== 'combined');
</script>

<div
  class={cn(
    'bg-card relative flex h-full w-full flex-col overflow-hidden rounded-md border',
    editing && 'ring-primary/40 ring-2'
  )}
>
  {#if editing}
    <!-- Edit chrome: dragging happens on this bar so the controls below can't be hit. -->
    <div
      class={cn(
        'bg-muted/60 border-border/60 flex shrink-0 items-center gap-1 border-b px-1 py-1 select-none',
        draggable && 'cursor-grab touch-none active:cursor-grabbing'
      )}
      onpointerdown={draggable ? onDragStart : undefined}
      title={draggable ? m.dashboards_block_drag() : undefined}
      role="presentation"
    >
      {#if draggable}
        <GripVertical class="text-muted-foreground size-4 shrink-0" />
      {/if}
      <span class="min-w-0 flex-1 truncate px-1 text-sm font-semibold">{title}</span>
      <Button
        variant="ghost"
        size="icon"
        class="size-7"
        aria-label={m.dashboards_block_configure()}
        title={m.dashboards_block_configure()}
        onpointerdown={(e: PointerEvent) => e.stopPropagation()}
        onclick={onConfigure}
      >
        <Settings2 class="size-4" />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        class="text-destructive hover:text-destructive size-7"
        aria-label={m.dashboards_block_remove()}
        title={m.dashboards_block_remove()}
        onpointerdown={(e: PointerEvent) => e.stopPropagation()}
        onclick={onRemove}
      >
        <Trash2 class="size-4" />
      </Button>
    </div>
  {/if}

  <div
    class={cn('min-h-0 flex-1 overflow-auto', editing && 'pointer-events-none opacity-60')}
    inert={editing}
  >
    {#if resolved.missing}
      <div
        class="text-muted-foreground flex h-full flex-col items-center justify-center gap-2 p-4 text-center text-sm"
      >
        <CircleAlert class="size-6" />
        <p>{incomplete ? m.dashboards_block_unavailable() : m.dashboards_block_missing()}</p>
      </div>
    {:else if isSingle && resolved.shockers[0]}
      {@const shocker = resolved.shockers[0]}
      <!-- Keyed: pointing the block at another shocker must not carry over the old one's values. -->
      {#key shocker.id}
        <DashboardShockerCard
          {shocker}
          memoryKey={controlKey(widget.id, shocker.id)}
          title={widget.title ?? undefined}
          disabled={editing}
          class="min-h-full w-full rounded-none border-0"
        />
      {/key}
    {:else}
      {#if !editing}
        <div class="border-border/60 flex items-center gap-2 border-b px-3 py-2">
          <h2 class="min-w-0 flex-1 truncate text-sm font-semibold" {title}>{title}</h2>
          <span class="text-muted-foreground shrink-0 text-xs">
            {m.shockers_count({ count: resolved.shockers.length })}
          </span>
        </div>
      {/if}

      {#if resolved.missingCount > 0}
        <p
          class="text-muted-foreground border-border/60 flex items-center gap-1.5 border-b px-3 py-1.5 text-xs"
        >
          <CircleAlert class="size-3.5 shrink-0" />
          {incomplete
            ? m.dashboards_group_unavailable({ count: resolved.missingCount })
            : m.dashboards_group_missing({ count: resolved.missingCount })}
        </p>
      {/if}

      {#if resolved.shockers.length === 0}
        <p class="text-muted-foreground p-4 text-center text-sm">
          {m.dashboards_block_no_shockers()}
        </p>
      {:else}
        <div class="flex flex-col gap-3 p-2">
          {#if showCombined}
            <CombinedControlModule
              shockers={resolved.shockers}
              memoryKey={controlKey(widget.id)}
              disabled={editing}
            />
          {/if}
          {#if showIndividual}
            <div class="grid grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] gap-2">
              {#each resolved.shockers as shocker (shocker.id)}
                <DashboardShockerCard
                  {shocker}
                  memoryKey={controlKey(widget.id, shocker.id)}
                  disabled={editing}
                  class="w-full"
                />
              {/each}
            </div>
          {/if}
        </div>
      {/if}
    {/if}
  </div>

  {#if editing && draggable}
    <div
      class="absolute right-0 bottom-0 z-20 size-5 cursor-se-resize touch-none"
      onpointerdown={onResizeStart}
      title={m.dashboards_block_resize()}
      role="presentation"
    >
      <svg viewBox="0 0 20 20" class="text-muted-foreground size-full" aria-hidden="true">
        <path d="M18 8 L8 18 M18 13 L13 18" stroke="currentColor" stroke-width="2" />
      </svg>
    </div>
  {/if}
</div>
