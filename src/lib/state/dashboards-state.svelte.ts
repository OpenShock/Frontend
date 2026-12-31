import type { DashboardResponse } from '#lib/api/index.js';
import {
  dashboardsCreate,
  dashboardsDelete,
  dashboardsList,
  dashboardsUpdate,
} from '#lib/api/index.js';
import { type DashboardLayout, parseLayout, serializeLayout } from '#lib/dashboards/layout.js';
import { latestRequest } from '#lib/utils/latest-request.js';

/** Mirrors the backend limit (ApiHardLimits.MaxDashboardsPerUser). */
export const MAX_DASHBOARDS = 25;
export const DASHBOARD_NAME_MAX_LENGTH = 64;

export interface Dashboard {
  id: string;
  name: string;
  layout: DashboardLayout;
}

function fromResponse(response: DashboardResponse): Dashboard {
  return { id: response.id, name: response.name, layout: parseLayout(response.layout) };
}

let dashboards = $state<Dashboard[]>([]);
let loaded = $state(false);

export const dashboardsState = {
  get list() {
    return dashboards;
  },
  get loaded() {
    return loaded;
  },
};

export const refreshDashboards = latestRequest(async (signal) => {
  const data = await dashboardsList({ signal });
  if (signal.aborted) return;
  dashboards = data.map(fromResponse);
  loaded = true;
});

export async function createDashboard(name: string, layout: DashboardLayout): Promise<Dashboard> {
  const data = await dashboardsCreate({ body: { name, layout: serializeLayout(layout) } });
  const created = fromResponse(data);
  dashboards = [...dashboards, created];
  return created;
}

export async function saveDashboard(
  id: string,
  name: string,
  layout: DashboardLayout
): Promise<Dashboard> {
  const data = await dashboardsUpdate({
    path: { dashboardId: id },
    body: { name, layout: serializeLayout(layout) },
  });
  const saved = fromResponse(data);
  dashboards = dashboards.map((d) => (d.id === id ? saved : d));
  return saved;
}

export async function deleteDashboard(id: string): Promise<void> {
  await dashboardsDelete({ path: { dashboardId: id } });
  dashboards = dashboards.filter((d) => d.id !== id);
}
