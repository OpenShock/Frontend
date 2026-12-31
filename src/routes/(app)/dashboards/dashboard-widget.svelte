<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import {
    ArrowDown,
    ArrowUp,
    CircleAlert,
    Copy,
    GripVertical,
    Settings2,
    Trash2,
  } from '@lucide/svelte';
  import { Button } from '@openshock/svelte-core/components/ui/button';
  import { cn } from '@openshock/svelte-core/utils';
  import CombinedControlModule from '#lib/components/ControlModules/CombinedControlModule.svelte';
  import PresetsModule from '#lib/components/ControlModules/PresetsModule.svelte';
  import { type ShockerCatalog, resolveSource } from '#lib/dashboards/catalog.js';
  import { controlKey } from '#lib/dashboards/control-memory.js';
  import type { Widget } from '#lib/dashboards/layout.js';
  import GroupStatus from '#lib/components/ControlModules/impl/GroupStatus.svelte';
  import LiveToggle from '#lib/components/ControlModules/impl/LiveToggle.svelte';
  import { GroupControl } from '#lib/dashboards/group-control.svelte.js';
  import { GroupLive } from '#lib/dashboards/group-live.svelte.js';
  import DashboardActivity from './dashboard-activity.svelte';
  import DashboardLogs from './dashboard-logs.svelte';
  import DashboardStats from './dashboard-stats.svelte';
  import DashboardShockerCard from './dashboard-shocker-card.svelte';

  interface Props {
    widget: Widget;
    catalog: ShockerCatalog;
    editing: boolean;
    /** Hubs or shares failed to load, so a missing source may well still exist. */
    incomplete: boolean;
    /** Whether blocks can be dragged (false on narrow screens). */
    draggable: boolean;
    /** Whether the panel shows this block's settings. */
    selected?: boolean;
    onDragStart?: (event: PointerEvent) => void;
    onResizeStart?: (event: PointerEvent) => void;
    /** Moves or resizes the block by whole cells, for keyboard users. */
    onNudge?: (delta: { x: number; y: number; w: number; h: number }) => void;
    /** Moves the block up or down in the single-column view; absent at either end. */
    onMoveUp?: () => void;
    onMoveDown?: () => void;
    /** Reports how tall the block has to be to show its controls without scrolling, in pixels. */
    onNeededHeight?: (height: number) => void;
    onDuplicate: () => void;
    onConfigure: () => void;
    onRemove: () => void;
  }

  let {
    widget,
    catalog,
    editing,
    incomplete,
    draggable,
    selected = false,
    onDragStart,
    onResizeStart,
    onNudge,
    onMoveUp,
    onMoveDown,
    onNeededHeight,
    onDuplicate,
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
      case 'own':
        return m.dashboards_own_title();
    }
  });

  // Logs and stats only exist for own shockers; the API doesn't share the owner's with us.
  const ownIds = $derived(resolved.shockers.filter((s) => !s.owner).map((s) => s.id));

  function onHandleKeydown(event: KeyboardEvent) {
    const step = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    }[event.key];
    if (!step || !onNudge) return;
    event.preventDefault();
    const [x, y] = step;
    onNudge(event.shiftKey ? { x: 0, y: 0, w: x, h: y } : { x, y, w: 0, h: 0 });
  }

  const isSingle = $derived(widget.source.kind === 'shocker');
  const showCombined = $derived(!isSingle && widget.mode !== 'individual');
  const showIndividual = $derived(!isSingle && widget.mode !== 'combined');

  /** Whether the block has something that controls all its shockers at once. */
  const isGroupControl = $derived(
    widget.view === 'presets' || (widget.view === 'control' && showCombined)
  );
  const group = new GroupControl(() => resolved.shockers);
  const live = new GroupLive(() =>
    isGroupControl && widget.view === 'control' ? resolved.shockers : []
  );
  $effect(() => {
    if (editing) live.stop();
  });

  let contentHeight = $state(0);
  $effect(() => {
    // Logs are meant to scroll, and the edit bar would change the measurement.
    if (editing || resolved.missing || !contentHeight) return;
    if (widget.view === 'control' || widget.view === 'presets') onNeededHeight?.(contentHeight + 2);
  });
</script>

<div
  class={cn(
    'bg-card relative flex h-full w-full flex-col overflow-hidden rounded-md border transition-shadow duration-200 motion-reduce:transition-none',
    editing && (selected ? 'ring-primary ring-2' : 'ring-primary/30 ring-1')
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
        <button
          type="button"
          class="text-muted-foreground focus-visible:ring-ring shrink-0 cursor-grab rounded-sm outline-none focus-visible:ring-2"
          aria-label={m.dashboards_block_move({ title })}
          onkeydown={onHandleKeydown}
        >
          <GripVertical class="size-4" />
        </button>
      {:else}
        <Button
          variant="ghost"
          size="icon"
          class="size-7"
          aria-label={m.dashboards_block_up()}
          title={m.dashboards_block_up()}
          disabled={!onMoveUp}
          onclick={onMoveUp}
        >
          <ArrowUp class="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          class="size-7"
          aria-label={m.dashboards_block_down()}
          title={m.dashboards_block_down()}
          disabled={!onMoveDown}
          onclick={onMoveDown}
        >
          <ArrowDown class="size-4" />
        </Button>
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
        class="size-7"
        aria-label={m.dashboards_block_duplicate()}
        title={m.dashboards_block_duplicate()}
        onpointerdown={(e: PointerEvent) => e.stopPropagation()}
        onclick={onDuplicate}
      >
        <Copy class="size-4" />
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
    <div bind:offsetHeight={contentHeight} class={resolved.missing ? 'h-full' : undefined}>
      {#if resolved.missing}
        <div
          class="text-muted-foreground flex h-full flex-col items-center justify-center gap-2 p-4 text-center text-sm"
        >
          <CircleAlert class="size-6" />
          <p>{incomplete ? m.dashboards_block_unavailable() : m.dashboards_block_missing()}</p>
        </div>
      {:else if widget.view === 'control' && isSingle && resolved.shockers[0]}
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
            {#if resolved.shockers.length > 0 && isGroupControl}
              <GroupStatus {group} total={resolved.shockers.length} />
            {:else}
              <span class="text-muted-foreground shrink-0 text-xs">
                {m.shockers_count({ count: resolved.shockers.length })}
              </span>
            {/if}
            {#if live.available}
              <LiveToggle
                label={m.dashboards_live_group()}
                active={live.active && !live.connecting}
                connecting={live.connecting}
                disabled={!live.active && !live.canStart}
                onclick={() => (live.active ? live.stop() : live.start())}
              >
                {m.dashboards_live_group()}
              </LiveToggle>
            {/if}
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
        {:else if widget.view === 'presets'}
          <div class="p-2">
            <PresetsModule {group} presets={widget.presets} disabled={editing} />
          </div>
        {:else if widget.view !== 'control' && ownIds.length === 0}
          <p class="text-muted-foreground p-4 text-center text-sm">{m.dashboards_own_only()}</p>
        {:else if widget.view === 'activity'}
          <DashboardActivity shockerIds={ownIds} all={widget.source.kind === 'own'} />
        {:else if widget.view === 'logs'}
          <DashboardLogs
            shockerIds={ownIds}
            all={widget.source.kind === 'own'}
            class={draggable ? undefined : 'max-h-96 overflow-auto'}
          />
        {:else if widget.view === 'stats'}
          <DashboardStats shockerIds={ownIds} />
        {:else}
          <div class="flex flex-col gap-3 p-2">
            {#if showCombined}
              <CombinedControlModule
                shockers={resolved.shockers}
                {group}
                {live}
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
