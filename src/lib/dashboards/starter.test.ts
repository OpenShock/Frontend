import { describe, expect, it } from 'vitest';
import type { CatalogHub, ShockerCatalog } from './catalog';
import { GRID_COLUMNS, type GridRect, compact, rectsOverlap } from './layout';
import { starterHub, starterLayout } from './starter';

function hubOf(name: string, count: number, owner?: string): CatalogHub {
  return {
    id: name,
    name,
    owner: owner ? { id: owner, name: owner } : null,
    shockerIds: Array.from({ length: count }, (_, i) => `${name}-${i}`),
  };
}

function catalogOf(...hubs: CatalogHub[]): ShockerCatalog {
  return { shockers: new Map(), hubs: new Map(hubs.map((h) => [h.id, h])), owners: new Map() };
}

describe('starterHub', () => {
  it("is the user's first hub with shockers", () => {
    const catalog = catalogOf(
      hubOf('A', 1, 'alex'),
      hubOf('Empty', 0),
      hubOf('Z', 2),
      hubOf('B', 1)
    );
    expect(starterHub(catalog)?.id).toBe('Z');
  });

  it('falls back to a shared hub, and to nothing without shockers', () => {
    expect(starterHub(catalogOf(hubOf('Empty', 0), hubOf('A', 1, 'alex')))?.id).toBe('A');
    expect(starterHub(catalogOf(hubOf('Empty', 0)))).toBeUndefined();
  });
});

describe('starterLayout', () => {
  it.each([1, 2, 5])('fills both columns evenly with %i shockers', (count) => {
    const { widgets } = starterLayout(hubOf('Mine', count));
    expect(widgets.map((w) => w.view)).toEqual(['control', 'activity', 'presets', 'stats', 'logs']);
    for (const [i, a] of widgets.entries()) {
      expect(a.source).toEqual({ kind: 'hub', hubId: 'Mine' });
      for (const b of widgets.slice(i + 1)) expect(rectsOverlap(a, b)).toBe(false);
    }
    expect(compact(widgets)).toEqual(widgets);
    const bottom = (w: GridRect) => w.y + w.h;
    const [, , , stats, logs] = widgets;
    expect(bottom(logs)).toBe(bottom(stats));
    expect(logs.x + logs.w).toBe(GRID_COLUMNS);
  });

  it('only has a combined control for several shockers', () => {
    expect(starterLayout(hubOf('Mine', 1)).widgets[0].mode).toBe('individual');
    expect(starterLayout(hubOf('Mine', 2)).widgets[0].mode).toBe('both');
  });

  it('never presets a shock', () => {
    const presets = starterLayout(hubOf('Mine', 2)).widgets.flatMap((w) => w.presets);
    expect(presets.length).toBeGreaterThan(0);
    expect(presets.some((p) => p.type === 'Shock')).toBe(false);
  });

  it("leaves out what isn't available for shared hubs", () => {
    const { widgets } = starterLayout(hubOf('A', 1, 'alex'));
    expect(widgets.map((w) => w.view)).toEqual(['control', 'presets']);
  });
});
