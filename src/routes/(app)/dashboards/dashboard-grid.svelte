<script lang="ts">
  import { cn } from '@openshock/svelte-core/utils';
  import type { ShockerCatalog } from '#lib/dashboards/catalog.js';
  import {
    GRID_COLUMNS,
    type GridRect,
    type Widget,
    clampRect,
    layoutHeight,
    placeWidget,
    readingOrder,
  } from '#lib/dashboards/layout.js';
  import DashboardWidget from './dashboard-widget.svelte';

  interface Props {
    widgets: Widget[];
    catalog: ShockerCatalog;
    editing: boolean;
    /** Hubs or shares failed to load, so a missing source may well still exist. */
    incomplete?: boolean;
    /** Narrow screens render a single column and disable dragging; bindable so the page can explain. */
    narrow?: boolean;
    onchange: (widgets: Widget[]) => void;
    onConfigure: (id: string) => void;
    onRemove: (id: string) => void;
  }

  let {
    widgets,
    catalog,
    editing,
    incomplete = false,
    narrow = $bindable(false),
    onchange,
    onConfigure,
    onRemove,
  }: Props = $props();

  const ROW_HEIGHT = 40;
  const GAP = 12;
  const NARROW_BREAKPOINT = 768;
  /** Extra empty rows below the content while editing, so blocks can be dragged further down. */
  const EDIT_SPARE_ROWS = 6;

  let container = $state<HTMLDivElement>();
  let width = $state(0);

  $effect(() => {
    narrow = width > 0 && width < NARROW_BREAKPOINT;
  });

  const pitchX = $derived((width + GAP) / GRID_COLUMNS);
  const pitchY = ROW_HEIGHT + GAP;

  interface DragState {
    id: string;
    mode: 'move' | 'resize';
    pointerId: number;
    /** Pointer position at drag start, relative to the grid container. */
    startX: number;
    startY: number;
    /** Current pointer offset from the start, in pixels. */
    dx: number;
    dy: number;
    origin: GridRect;
    target: GridRect;
    preview: Widget[];
  }

  let drag = $state<DragState | null>(null);

  const items = $derived(drag ? drag.preview : widgets);
  const rows = $derived(layoutHeight(items) + (editing ? EDIT_SPARE_ROWS : 0));
  const containerHeight = $derived(Math.max(0, rows * pitchY - GAP));

  function toPx(r: GridRect) {
    return {
      left: r.x * pitchX,
      top: r.y * pitchY,
      width: r.w * pitchX - GAP,
      height: r.h * pitchY - GAP,
    };
  }

  function style(px: { left: number; top: number; width: number; height: number }) {
    return `left:${px.left}px;top:${px.top}px;width:${px.width}px;height:${px.height}px`;
  }

  function relativePointer(event: PointerEvent) {
    const rect = container!.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  function startDrag(event: PointerEvent, widget: Widget, mode: DragState['mode']) {
    if (event.button !== 0 || !container || narrow) return;
    event.preventDefault();
    event.stopPropagation();
    const { x, y } = relativePointer(event);
    const origin = { x: widget.x, y: widget.y, w: widget.w, h: widget.h };
    drag = {
      id: widget.id,
      mode,
      pointerId: event.pointerId,
      startX: x,
      startY: y,
      dx: 0,
      dy: 0,
      origin,
      target: origin,
      preview: widgets,
    };
  }

  function onPointerMove(event: PointerEvent) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const { x, y } = relativePointer(event);
    drag.dx = x - drag.startX;
    drag.dy = y - drag.startY;

    const cx = Math.round(drag.dx / pitchX);
    const cy = Math.round(drag.dy / pitchY);
    const { origin } = drag;
    const target = clampRect(
      drag.mode === 'move'
        ? { ...origin, x: origin.x + cx, y: origin.y + cy }
        : { ...origin, w: origin.w + cx, h: origin.h + cy }
    );

    const t = drag.target;
    if (t.x === target.x && t.y === target.y && t.w === target.w && t.h === target.h) return;
    drag.target = target;
    drag.preview = placeWidget(widgets, drag.id, target);
  }

  function endDrag(event: PointerEvent) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const { preview, target, origin } = drag;
    drag = null;
    const changed =
      target.x !== origin.x ||
      target.y !== origin.y ||
      target.w !== origin.w ||
      target.h !== origin.h;
    if (changed) onchange(preview);
  }

  function cancelDrag() {
    drag = null;
  }

  // Leaving edit mode mid-drag (e.g. pressing Cancel with the keyboard) drops the drag.
  $effect(() => {
    if (!editing) drag = null;
  });

  /** The dragged block follows the pointer freely; everything else sits on its snapped cell. */
  function boxStyle(widget: Widget): string {
    if (drag && drag.id === widget.id) {
      const origin = toPx(drag.origin);
      if (drag.mode === 'move') {
        return style({ ...origin, left: origin.left + drag.dx, top: origin.top + drag.dy });
      }
      return style({
        ...origin,
        width: Math.max(origin.width + drag.dx, pitchX - GAP),
        height: Math.max(origin.height + drag.dy, pitchY - GAP),
      });
    }
    return style(toPx(widget));
  }
</script>

<svelte:window
  onpointermove={onPointerMove}
  onpointerup={endDrag}
  onpointercancel={cancelDrag}
  onkeydown={(e) => {
    if (e.key === 'Escape') cancelDrag();
  }}
/>

<div bind:this={container} bind:clientWidth={width} class="w-full">
  {#if narrow}
    <div class="flex flex-col gap-3">
      {#each readingOrder(widgets) as widget (widget.id)}
        <DashboardWidget
          {widget}
          {catalog}
          {editing}
          {incomplete}
          draggable={false}
          onConfigure={() => onConfigure(widget.id)}
          onRemove={() => onRemove(widget.id)}
        />
      {/each}
    </div>
  {:else if width > 0}
    <div class="relative w-full" style="height:{containerHeight}px">
      {#if editing}
        <!-- Column guides -->
        <div class="pointer-events-none absolute inset-0" aria-hidden="true">
          {#each { length: GRID_COLUMNS } as _, col (col)}
            <div
              class="bg-muted/40 absolute top-0 bottom-0 rounded-sm"
              style="left:{col * pitchX}px;width:{pitchX - GAP}px"
            ></div>
          {/each}
        </div>
      {/if}

      {#if drag}
        {@const target = drag.preview.find((w) => w.id === drag?.id)}
        {#if target}
          <div
            class="border-primary/60 bg-primary/10 absolute rounded-md border-2 border-dashed transition-all duration-100"
            style={style(toPx(target))}
            aria-hidden="true"
          ></div>
        {/if}
      {/if}

      {#each items as widget (widget.id)}
        {@const active = drag?.id === widget.id}
        <div
          class={cn(
            'absolute',
            active
              ? 'z-30 opacity-90 shadow-2xl'
              : 'z-10 transition-[left,top,width,height] duration-150 ease-out'
          )}
          style={boxStyle(widget)}
        >
          <DashboardWidget
            {widget}
            {catalog}
            {editing}
            {incomplete}
            draggable
            onDragStart={(e) => startDrag(e, widget, 'move')}
            onResizeStart={(e) => startDrag(e, widget, 'resize')}
            onConfigure={() => onConfigure(widget.id)}
            onRemove={() => onRemove(widget.id)}
          />
        </div>
      {/each}
    </div>
  {/if}
</div>
