import { describe, expect, it } from 'vitest';
import {
  GRID_COLUMNS,
  type Widget,
  appendWidget,
  clampRect,
  compact,
  emptyLayout,
  layoutsEqual,
  parseLayout,
  placeWidget,
  rectsOverlap,
  removeWidget,
  serializeLayout,
} from './layout';

function widget(id: string, x: number, y: number, w: number, h: number): Widget {
  return {
    id,
    x,
    y,
    w,
    h,
    title: null,
    source: { kind: 'shocker', shockerId: id },
    mode: 'individual',
  };
}

function noOverlaps(items: Widget[]) {
  for (const a of items) for (const b of items) if (a !== b) expect(rectsOverlap(a, b)).toBe(false);
}

const pos = (items: Widget[]) => Object.fromEntries(items.map((w) => [w.id, [w.x, w.y, w.w, w.h]]));

describe('parseLayout', () => {
  it('returns an empty layout for missing or malformed input', () => {
    expect(parseLayout(null)).toEqual(emptyLayout());
    expect(parseLayout('not json')).toEqual(emptyLayout());
    expect(parseLayout('[]')).toEqual(emptyLayout());
    expect(parseLayout('{"widgets": 5}')).toEqual(emptyLayout());
  });

  it('drops invalid widgets and keeps valid ones', () => {
    const layout = parseLayout(
      JSON.stringify({
        version: 1,
        widgets: [
          { id: 'a', x: 0, y: 0, w: 3, h: 6, source: { kind: 'shocker', shockerId: 's1' } },
          { id: 'b', source: { kind: 'nope' } },
          { id: 'c', source: { kind: 'group', shockerIds: [] } },
          'garbage',
          { id: 'd', x: 3, y: 0, w: 4, h: 6, source: { kind: 'hub', hubId: 'h1' }, mode: 'both' },
        ],
      })
    );
    expect(layout.widgets.map((w) => w.id)).toEqual(['a', 'd']);
    expect(layout.widgets[1].mode).toBe('both');
  });

  it('clamps sizes into the grid and resolves overlaps', () => {
    const layout = parseLayout(
      JSON.stringify({
        widgets: [
          { id: 'a', x: -5, y: 0, w: 99, h: 1, source: { kind: 'owner', ownerId: 'o' } },
          { id: 'b', x: 0, y: 0, w: 3, h: 4, source: { kind: 'shocker', shockerId: 's' } },
        ],
      })
    );
    const [a, b] = layout.widgets;
    expect(a.x).toBe(0);
    expect(a.w).toBe(GRID_COLUMNS);
    expect(a.h).toBeGreaterThanOrEqual(3);
    noOverlaps(layout.widgets);
    expect(b.y).toBe(a.y + a.h);
  });

  it('dedupes group shocker ids and replaces duplicate widget ids', () => {
    const layout = parseLayout(
      JSON.stringify({
        widgets: [
          { id: 'x', source: { kind: 'group', shockerIds: ['1', '1', '2'] } },
          { id: 'x', source: { kind: 'shocker', shockerId: '3' } },
        ],
      })
    );
    expect(layout.widgets[0].source).toEqual({ kind: 'group', shockerIds: ['1', '2'] });
    expect(layout.widgets[0].id).not.toBe(layout.widgets[1].id);
  });

  it('round-trips through serializeLayout', () => {
    const original = {
      version: 1 as const,
      widgets: [widget('a', 0, 0, 3, 6), widget('b', 3, 0, 3, 6)],
    };
    const parsed = parseLayout(serializeLayout(original));
    expect(layoutsEqual(parsed, original)).toBe(true);
  });
});

describe('clampRect', () => {
  it('keeps rects inside the columns', () => {
    expect(clampRect({ x: 11, y: -2, w: 4, h: 3 })).toEqual({ x: 8, y: 0, w: 4, h: 3 });
    expect(clampRect({ x: 0, y: 0, w: 1, h: 1 })).toEqual({ x: 0, y: 0, w: 2, h: 3 });
  });
});

describe('compact', () => {
  it('floats blocks up into free space', () => {
    const result = compact([widget('a', 0, 5, 3, 3), widget('b', 3, 10, 3, 3)]);
    expect(pos(result)).toEqual({ a: [0, 0, 3, 3], b: [3, 0, 3, 3] });
  });

  it('stacks blocks in the same columns', () => {
    const result = compact([widget('a', 0, 0, 4, 3), widget('b', 2, 1, 4, 3)]);
    expect(pos(result)).toEqual({ a: [0, 0, 4, 3], b: [2, 3, 4, 3] });
  });

  it('preserves input order', () => {
    const result = compact([widget('b', 0, 3, 3, 3), widget('a', 0, 0, 3, 3)]);
    expect(result.map((w) => w.id)).toEqual(['b', 'a']);
  });
});

describe('placeWidget', () => {
  const base = [widget('a', 0, 0, 6, 4), widget('b', 0, 4, 6, 4), widget('c', 6, 0, 6, 4)];

  it('swaps vertically when dropping a block onto the one above it', () => {
    const result = placeWidget(base, 'b', { x: 0, y: 0, w: 6, h: 4 });
    expect(pos(result).b).toEqual([0, 0, 6, 4]);
    expect(pos(result).a).toEqual([0, 4, 6, 4]);
    noOverlaps(result);
  });

  it('swaps when dragging a block partially over the one below it', () => {
    const result = placeWidget(base, 'a', { x: 0, y: 2, w: 6, h: 4 });
    expect(pos(result).b).toEqual([0, 0, 6, 4]);
    expect(pos(result).a).toEqual([0, 4, 6, 4]);
    noOverlaps(result);
  });

  it('moves a block across columns and settles the rest', () => {
    const result = placeWidget(base, 'c', { x: 0, y: 0, w: 6, h: 4 });
    expect(pos(result).c).toEqual([0, 0, 6, 4]);
    noOverlaps(result);
    // Column 6-11 is now empty, nothing floats there because a and b keep their x.
    expect(result.every((w) => w.id === 'c' || w.x === 0)).toBe(true);
  });

  it('pushes blocks down when a resize grows into them', () => {
    const result = placeWidget(base, 'a', { x: 0, y: 0, w: 12, h: 4 });
    expect(pos(result).a).toEqual([0, 0, 12, 4]);
    expect(pos(result).c[1]).toBeGreaterThanOrEqual(4);
    noOverlaps(result);
  });

  it('clamps the target into the grid', () => {
    const result = placeWidget(base, 'c', { x: 20, y: -3, w: 6, h: 4 });
    expect(pos(result).c).toEqual([6, 0, 6, 4]);
  });
});

describe('append/remove', () => {
  it('appends below existing blocks and compacts on remove', () => {
    let layout = { version: 1 as const, widgets: [widget('a', 0, 0, 12, 4)] };
    layout = appendWidget(layout, {
      id: 'b',
      w: 3,
      h: 6,
      title: null,
      source: { kind: 'shocker', shockerId: 'b' },
      mode: 'individual',
    });
    expect(pos(layout.widgets).b).toEqual([0, 4, 3, 6]);
    layout = removeWidget(layout, 'a');
    expect(pos(layout.widgets).b).toEqual([0, 0, 3, 6]);
  });
});
