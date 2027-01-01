import { m } from '#lib/paraglide/messages.js';
import type { CatalogHub, ShockerCatalog } from './catalog';
import { type DashboardLayout, GRID_COLUMNS, LAYOUT_VERSION, type Widget } from './layout';
import type { Preset } from './presets';

/** One tap reaches every shocker of the hub, so shocks are left for the user to add. */
const STARTER_PRESETS: Preset[] = [
  { name: null, type: 'Vibrate', intensity: 25, duration: 1 },
  { name: null, type: 'Vibrate', intensity: 50, duration: 1 },
  { name: null, type: 'Vibrate', intensity: 50, duration: 3 },
  { name: null, type: 'Sound', intensity: 50, duration: 1 },
];

/** The hub a starter dashboard is about: the user's first one with shockers, else a shared one. */
export function starterHub(catalog: ShockerCatalog): CatalogHub | undefined {
  const hubs = [...catalog.hubs.values()].filter((h) => h.shockerIds.length > 0);
  return hubs.find((h) => !h.owner) ?? hubs[0];
}

/** A ready-to-use layout for one hub: its controls and stats, next to activity, presets and logs. */
export function starterLayout(hub: CatalogHub): DashboardLayout {
  const count = hub.shockerIds.length;
  const block = (
    view: Widget['view'],
    title: string | null,
    x: number,
    y: number,
    w: number,
    h: number
  ): Widget => ({
    id: crypto.randomUUID(),
    title,
    source: { kind: 'hub', hubId: hub.id },
    view,
    // A combined control only makes sense for more than one shocker.
    mode: count === 1 ? 'individual' : 'both',
    presets: view === 'presets' ? STARTER_PRESETS.map((p) => ({ ...p })) : [],
    x,
    y,
    w,
    h,
  });

  // Two cards fit side by side under the combined control; more need another row.
  const left = count === 1 ? 4 : 6;
  const controlHeight = count === 1 ? 7 : count === 2 ? 11 : 14;
  const right = GRID_COLUMNS - left;
  const control = block('control', null, 0, 0, left, controlHeight);
  const presetsHeight = 3;

  // Activity, logs and stats only exist for own shockers.
  if (hub.owner) {
    const presets = block('presets', m.dashboards_view_presets(), left, 0, right, presetsHeight);
    return { version: LAYOUT_VERSION, widgets: [control, presets] };
  }

  const activityHeight = 3;
  const statsHeight = 5;
  const logsY = activityHeight + presetsHeight;
  return {
    version: LAYOUT_VERSION,
    widgets: [
      control,
      block('activity', m.dashboards_view_activity(), left, 0, right, activityHeight),
      block('presets', m.dashboards_view_presets(), left, activityHeight, right, presetsHeight),
      block('stats', m.dashboards_view_stats(), 0, controlHeight, left, statsHeight),
      // Scrolls, so it can take whatever height makes both columns end together.
      block(
        'logs',
        m.dashboards_view_logs(),
        left,
        logsY,
        right,
        controlHeight + statsHeight - logsY
      ),
    ],
  };
}
