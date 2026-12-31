import { describe, expect, it } from 'vitest';
import type { CatalogHub, ShockerCatalog } from './catalog';
import { GRID_COLUMNS, compact, rectsOverlap } from './layout';
import { hasStarterContent, starterLayout } from './starter';

function catalogOf(...hubs: [name: string, shockers: number, owner?: string][]): ShockerCatalog {
  const entries = hubs.map(([name, count, owner]): [string, CatalogHub] => [
    name,
    {
      id: name,
      name,
      owner: owner ? { id: owner, name: owner } : null,
      shockerIds: Array.from({ length: count }, (_, i) => `${name}-${i}`),
    },
  ]);
  return { shockers: new Map(), hubs: new Map(entries), owners: new Map() };
}

describe('starterLayout', () => {
  it('adds one block per hub with shockers, own hubs first', () => {
    const layout = starterLayout(catalogOf(['A shared', 1, 'alex'], ['Empty', 0], ['Mine', 2]));
    expect(layout.widgets.map((w) => w.source)).toEqual([
      { kind: 'hub', hubId: 'Mine' },
      { kind: 'hub', hubId: 'A shared' },
    ]);
    expect(layout.widgets.map((w) => w.mode)).toEqual(['both', 'individual']);
  });

  it('packs blocks inside the grid without overlaps', () => {
    const { widgets } = starterLayout(
      catalogOf(['a', 1], ['b', 3], ['c', 1], ['d', 1], ['e', 2], ['f', 5])
    );
    expect(widgets).toHaveLength(6);
    for (const [i, a] of widgets.entries()) {
      expect(a.x + a.w).toBeLessThanOrEqual(GRID_COLUMNS);
      for (const b of widgets.slice(i + 1)) expect(rectsOverlap(a, b)).toBe(false);
    }
    expect(compact(widgets)).toEqual(widgets);
  });

  it('is only offered when a hub has shockers', () => {
    expect(hasStarterContent(catalogOf(['Empty', 0]))).toBe(false);
    expect(hasStarterContent(catalogOf(['Empty', 0], ['a', 1]))).toBe(true);
  });
});
