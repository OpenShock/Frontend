/**
 * Dashboard layout model and the grid placement engine.
 *
 * A dashboard's layout is stored on the server as an opaque JSON string; this module owns its
 * shape, parses it defensively (unknown or malformed blocks are dropped rather than breaking the
 * page) and implements the snap-grid behaviour used while dragging and resizing blocks.
 */

export const GRID_COLUMNS = 12;
export const LAYOUT_VERSION = 1;

/** What a block controls. Hub and owner sources are dynamic: new shockers show up automatically. */
export type WidgetSource =
  | { kind: 'shocker'; shockerId: string }
  | { kind: 'group'; shockerIds: string[] }
  | { kind: 'hub'; hubId: string }
  | { kind: 'owner'; ownerId: string };

export type WidgetSourceKind = WidgetSource['kind'];

/**
 * How a block with several shockers is controlled:
 * - `individual`: one control card per shocker
 * - `combined`: a single control that drives every shocker at once
 * - `both`: the combined control above the individual cards
 */
export type WidgetMode = 'individual' | 'combined' | 'both';

export interface GridRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Widget extends GridRect {
  id: string;
  title: string | null;
  source: WidgetSource;
  mode: WidgetMode;
}

export interface DashboardLayout {
  version: typeof LAYOUT_VERSION;
  widgets: Widget[];
}

export const MIN_WIDGET_W = 2;
export const MIN_WIDGET_H = 3;
export const MAX_WIDGET_H = 40;

export function emptyLayout(): DashboardLayout {
  return { version: LAYOUT_VERSION, widgets: [] };
}

/** Whether a source can contain more than one shocker (and so has a control mode). */
export function isMultiSource(source: WidgetSource): boolean {
  return source.kind !== 'shocker';
}

/** A sensible starting size for a new block, so its controls fit without scrolling. */
export function defaultWidgetSize(
  source: WidgetSource,
  mode: WidgetMode
): { w: number; h: number } {
  if (!isMultiSource(source)) return { w: 3, h: 7 };
  switch (mode) {
    case 'combined':
      return { w: 4, h: 8 };
    case 'individual':
      return { w: 6, h: 8 };
    case 'both':
      return { w: 6, h: 14 };
  }
}

// ---------------------------------------------------------------------------------------------
// Parsing / serialization
// ---------------------------------------------------------------------------------------------

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

function toInt(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : fallback;
}

function parseSource(raw: unknown): WidgetSource | null {
  if (!isObject(raw)) return null;
  switch (raw.kind) {
    case 'shocker':
      return isNonEmptyString(raw.shockerId) ? { kind: 'shocker', shockerId: raw.shockerId } : null;
    case 'group': {
      if (!Array.isArray(raw.shockerIds)) return null;
      const ids = [...new Set(raw.shockerIds.filter(isNonEmptyString))];
      return ids.length > 0 ? { kind: 'group', shockerIds: ids } : null;
    }
    case 'hub':
      return isNonEmptyString(raw.hubId) ? { kind: 'hub', hubId: raw.hubId } : null;
    case 'owner':
      return isNonEmptyString(raw.ownerId) ? { kind: 'owner', ownerId: raw.ownerId } : null;
    default:
      return null;
  }
}

function parseMode(raw: unknown): WidgetMode {
  return raw === 'individual' || raw === 'combined' || raw === 'both' ? raw : 'individual';
}

/** Keeps a rect inside the grid and above the minimum size. */
export function clampRect(rect: GridRect): GridRect {
  const w = Math.min(Math.max(rect.w, MIN_WIDGET_W), GRID_COLUMNS);
  const h = Math.min(Math.max(rect.h, MIN_WIDGET_H), MAX_WIDGET_H);
  const x = Math.min(Math.max(rect.x, 0), GRID_COLUMNS - w);
  const y = Math.max(rect.y, 0);
  return { x, y, w, h };
}

function parseWidget(raw: unknown): Widget | null {
  if (!isObject(raw)) return null;
  const source = parseSource(raw.source);
  if (!source) return null;
  const mode = parseMode(raw.mode);
  const size = defaultWidgetSize(source, mode);
  const rect = clampRect({
    x: toInt(raw.x, 0),
    y: toInt(raw.y, 0),
    w: toInt(raw.w, size.w),
    h: toInt(raw.h, size.h),
  });
  return {
    id: isNonEmptyString(raw.id) ? raw.id : crypto.randomUUID(),
    title: typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : null,
    source,
    mode,
    ...rect,
  };
}

/** Parses a stored layout. Never throws: anything unreadable yields an empty or partial layout. */
export function parseLayout(json: string | null | undefined): DashboardLayout {
  if (!json) return emptyLayout();
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return emptyLayout();
  }
  if (!isObject(raw) || !Array.isArray(raw.widgets)) return emptyLayout();

  const seen = new Set<string>();
  const widgets: Widget[] = [];
  for (const entry of raw.widgets) {
    const widget = parseWidget(entry);
    if (!widget) continue;
    if (seen.has(widget.id)) widget.id = crypto.randomUUID();
    seen.add(widget.id);
    widgets.push(widget);
  }
  // Stored positions may overlap (hand edits, older versions); settle them once on load.
  return { version: LAYOUT_VERSION, widgets: compact(widgets) };
}

export function serializeLayout(layout: DashboardLayout): string {
  return JSON.stringify({
    version: LAYOUT_VERSION,
    widgets: layout.widgets.map(({ id, title, source, mode, x, y, w, h }) => ({
      id,
      title,
      source,
      mode,
      x,
      y,
      w,
      h,
    })),
  });
}

export function cloneLayout(layout: DashboardLayout): DashboardLayout {
  return JSON.parse(serializeLayout(layout)) as DashboardLayout;
}

export function layoutsEqual(a: DashboardLayout, b: DashboardLayout): boolean {
  return serializeLayout(a) === serializeLayout(b);
}

// ---------------------------------------------------------------------------------------------
// Grid engine
// ---------------------------------------------------------------------------------------------

export function rectsOverlap(a: GridRect, b: GridRect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function layoutHeight(items: readonly GridRect[]): number {
  return items.reduce((max, r) => Math.max(max, r.y + r.h), 0);
}

/** Finds the lowest free row for `rect` (keeping its x/w/h), scanning down from the top. */
function firstFreeY(rect: GridRect, placed: readonly GridRect[]): number {
  let y = 0;
  for (;;) {
    const candidate = { ...rect, y };
    const blocker = placed.find((p) => rectsOverlap(candidate, p));
    if (!blocker) return y;
    y = blocker.y + blocker.h;
  }
}

/**
 * Settles every block with gravity: each one moves up as far as it can, in reading order.
 *
 * When `activeId` is given, that block is treated as being dropped at its current rect. Blocks it
 * overlaps are settled after it, or before it when `movingDown` is set, so dragging a block onto a
 * neighbour (in either direction) swaps the two instead of bouncing the dragged block back.
 */
export function compact<T extends GridRect & { id: string }>(
  items: readonly T[],
  activeId?: string,
  movingDown = false
): T[] {
  const active = activeId ? items.find((i) => i.id === activeId) : undefined;

  const sortKey = (item: T) => {
    if (active && item !== active && rectsOverlap(item, active)) {
      return active.y + (movingDown ? -0.5 : 0.5);
    }
    return item.y;
  };

  const order = [...items].sort((a, b) => {
    const dy = sortKey(a) - sortKey(b);
    if (dy !== 0) return dy;
    if (a === active) return -1;
    if (b === active) return 1;
    return a.x - b.x;
  });

  const placed: T[] = [];
  for (const item of order) {
    placed.push({ ...item, y: firstFreeY(item, placed) });
  }

  // Keep the caller's ordering so keyed lists don't reshuffle the DOM.
  const byId = new Map(placed.map((p) => [p.id, p]));
  return items.map((i) => byId.get(i.id)!);
}

/** Moves/resizes one block to `rect` and settles the rest around it. */
export function placeWidget<T extends GridRect & { id: string }>(
  items: readonly T[],
  id: string,
  rect: GridRect
): T[] {
  const target = clampRect(rect);
  const origin = items.find((i) => i.id === id);
  const next = items.map((i) => (i.id === id ? { ...i, ...target } : i));
  return compact(next, id, !!origin && target.y > origin.y);
}

/** Adds a block below everything else. */
export function appendWidget(
  layout: DashboardLayout,
  widget: Omit<Widget, 'x' | 'y'>
): DashboardLayout {
  const rect = clampRect({ x: 0, y: layoutHeight(layout.widgets), w: widget.w, h: widget.h });
  return {
    ...layout,
    widgets: compact([...layout.widgets, { ...widget, ...rect }]),
  };
}

export function removeWidget(layout: DashboardLayout, id: string): DashboardLayout {
  return { ...layout, widgets: compact(layout.widgets.filter((w) => w.id !== id)) };
}

/** Reading order (top-to-bottom, left-to-right), used for the single-column mobile view. */
export function readingOrder<T extends GridRect>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => a.y - b.y || a.x - b.x);
}
