import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DashboardPrefs } from './device-prefs.svelte';

const items = ['a', 'b', 'c'].map((id) => ({ id }));
const ids = (list: { id: string }[]) => list.map((i) => i.id).join('');

beforeEach(() => {
  // eslint-disable-next-line svelte/prefer-svelte-reactivity -- a plain fake
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('DashboardPrefs', () => {
  it('remembers the order, with new dashboards at the end', () => {
    const prefs = new DashboardPrefs();
    expect(ids(prefs.sort(items))).toBe('abc');
    prefs.move(items, 'c', -1);
    const again = new DashboardPrefs();
    expect(ids(again.sort([{ id: 'x' }, ...items, { id: 'y' }]))).toBe('acbxy');
  });

  it('ignores moves past either end', () => {
    const prefs = new DashboardPrefs();
    prefs.move(items, 'a', -1);
    prefs.move(items, 'c', 1);
    expect(ids(prefs.sort(items))).toBe('abc');
  });

  it('remembers the last dashboard and survives broken data', () => {
    new DashboardPrefs().lastId = 'b';
    expect(new DashboardPrefs().lastId).toBe('b');
    localStorage.setItem('openshock:dashboard-last', '{');
    localStorage.setItem('openshock:dashboard-order', '5');
    expect(new DashboardPrefs().lastId).toBeNull();
  });
});
