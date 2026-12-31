import type { WidgetView } from '#lib/dashboards/layout.js';
import { m } from '#lib/paraglide/messages.js';
import { Activity, ChartColumn, LayoutGrid, Logs, SlidersHorizontal } from '@lucide/svelte';

/** The types of blocks, in the order they are offered. */
export const widgetViews: {
  value: WidgetView;
  label: () => string;
  Icon: typeof SlidersHorizontal;
}[] = [
  { value: 'control', label: () => m.dashboards_view_control(), Icon: SlidersHorizontal },
  { value: 'presets', label: () => m.dashboards_view_presets(), Icon: LayoutGrid },
  { value: 'activity', label: () => m.dashboards_view_activity(), Icon: Activity },
  { value: 'logs', label: () => m.dashboards_view_logs(), Icon: Logs },
  { value: 'stats', label: () => m.dashboards_view_stats(), Icon: ChartColumn },
];
