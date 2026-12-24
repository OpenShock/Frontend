import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MAX_REMEMBERED,
  controlKey,
  flushControlMemory,
  recallControl,
  rememberControl,
} from './control-memory';

const KEY = 'openshock:dashboard-controls';
const defaults = { intensity: 25, duration: 1 };

let store: Map<string, string>;

beforeEach(() => {
  store = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  });
});
afterEach(() => {
  flushControlMemory();
  vi.unstubAllGlobals();
});

describe('control memory', () => {
  it('remembers blocks and the cards inside them separately', () => {
    rememberControl(controlKey('w'), { intensity: 60, duration: 2 });
    rememberControl(controlKey('w', 's'), { intensity: 10, duration: 5 });
    flushControlMemory();
    expect(recallControl('w')).toEqual({ intensity: 60, duration: 2 });
    expect(recallControl('w:s')).toEqual({ intensity: 10, duration: 5 });
    expect(recallControl('other')).toEqual(defaults);
  });

  it('does not store untouched defaults', () => {
    rememberControl('w', defaults);
    flushControlMemory();
    expect(store.size).toBe(0);
  });

  it('falls back or clamps when stored values are unusable', () => {
    store.set(KEY, 'not json');
    expect(recallControl('w')).toEqual(defaults);
    store.set(KEY, JSON.stringify([['w', { intensity: 900, duration: 'x' }], 5]));
    expect(recallControl('w')).toEqual({ intensity: 100, duration: 1 });
  });

  it('keeps what another tab wrote in the meantime', () => {
    rememberControl('mine', { intensity: 5, duration: 1 });
    store.set(KEY, JSON.stringify([['theirs', { intensity: 7, duration: 1 }]]));
    flushControlMemory();
    expect(recallControl('theirs').intensity).toBe(7);
    expect(recallControl('mine').intensity).toBe(5);
  });

  it('drops the oldest entries beyond the limit', () => {
    for (let i = 0; i <= MAX_REMEMBERED; i++)
      rememberControl(`w${i}`, { intensity: 1, duration: 1 });
    flushControlMemory();
    expect(recallControl('w0')).toEqual(defaults);
    expect(recallControl(`w${MAX_REMEMBERED}`).intensity).toBe(1);
  });

  it('survives storage being unavailable', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    });
    rememberControl('blocked', { intensity: 3, duration: 1 });
    expect(() => flushControlMemory()).not.toThrow();
    expect(recallControl('blocked').intensity).toBe(3);
  });
});
