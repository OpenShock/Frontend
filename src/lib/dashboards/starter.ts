import type { ShockerCatalog } from './catalog';
import {
  type DashboardLayout,
  GRID_COLUMNS,
  LAYOUT_VERSION,
  type Widget,
  type WidgetMode,
  compact,
  layoutHeight,
} from './layout';

/** Whether there is anything a starter layout could contain. */
export function hasStarterContent(catalog: ShockerCatalog): boolean {
  return [...catalog.hubs.values()].some((h) => h.shockerIds.length > 0);
}

/** A ready-to-use layout with one block per hub that has shockers, the user's own hubs first. */
export function starterLayout(catalog: ShockerCatalog): DashboardLayout {
  const hubs = [...catalog.hubs.values()]
    .filter((h) => h.shockerIds.length > 0)
    .sort((a, b) => Number(!!a.owner) - Number(!!b.owner) || a.name.localeCompare(b.name));

  const widgets: Widget[] = [];
  let x = 0;
  let y = 0;
  for (const hub of hubs) {
    // A combined control only makes sense for more than one shocker.
    const single = hub.shockerIds.length === 1;
    const mode: WidgetMode = single ? 'individual' : 'both';
    // Two cards fit side by side under the combined control; more need another row.
    const { w, h } = single ? { w: 4, h: 7 } : { w: 6, h: hub.shockerIds.length > 2 ? 14 : 11 };
    if (x + w > GRID_COLUMNS) {
      x = 0;
      y = layoutHeight(widgets);
    }
    widgets.push({
      id: crypto.randomUUID(),
      title: null,
      source: { kind: 'hub', hubId: hub.id },
      view: 'control',
      mode,
      presets: [],
      x,
      y,
      w,
      h,
    });
    x += w;
  }
  return { version: LAYOUT_VERSION, widgets: compact(widgets) };
}
