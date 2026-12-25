import { type DashboardLayout, parseLayout, serializeLayout, withNewIds } from './layout';

const FILE_TYPE = 'openshock-dashboard';

export interface DashboardFile {
  name: string;
  layout: DashboardLayout;
}

export function exportDashboard({ name, layout }: DashboardFile): string {
  const content = { type: FILE_TYPE, name, layout: JSON.parse(serializeLayout(layout)) };
  return JSON.stringify(content, null, 2);
}

/** Reads an exported dashboard, or null when the text isn't one. The blocks get new ids. */
export function importDashboard(text: string, maxNameLength: number): DashboardFile | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof raw !== 'object' || raw === null) return null;
  const { type, name, layout } = raw as Record<string, unknown>;
  if (type !== FILE_TYPE || typeof name !== 'string' || !name.trim()) return null;
  if (typeof layout !== 'object' || layout === null) return null;
  return {
    name: name.trim().slice(0, maxNameLength),
    layout: withNewIds(parseLayout(JSON.stringify(layout))),
  };
}

/** A safe file name for an exported dashboard. */
export function exportFileName(name: string): string {
  const slug = name
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
  return `${slug || 'dashboard'}.openshock.json`;
}
