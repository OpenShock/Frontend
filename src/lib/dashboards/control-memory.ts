/**
 * Remembers the intensity and duration last set on each dashboard block, on this device only: they
 * change with every touch of a slider, so they don't belong in the saved layout.
 */
import {
  ControlDurationDefault,
  ControlDurationProps,
  ControlIntensityDefault,
  ControlIntensityProps,
} from '#lib/constants/ControlConstants.js';

export interface ControlValues {
  intensity: number;
  /** Seconds. */
  duration: number;
}

const STORAGE_KEY = 'openshock:dashboard-controls';
/** Oldest entries are dropped beyond this, so removed blocks don't pile up. */
export const MAX_REMEMBERED = 300;
const WRITE_DELAY_MS = 300;

/** Values set but not written yet; sliders change far more often than storage should be written. */
const pending = new Map<string, ControlValues>();
let timer: ReturnType<typeof setTimeout> | undefined;

function toNumber(raw: unknown, min: number, max: number, fallback: number): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return fallback;
  return Math.min(Math.max(raw, min), max);
}

function toValues(raw: unknown): ControlValues {
  const { intensity, duration } = (raw ?? {}) as Partial<Record<keyof ControlValues, unknown>>;
  return {
    intensity: toNumber(
      intensity,
      ControlIntensityProps.min,
      ControlIntensityProps.max,
      ControlIntensityDefault
    ),
    duration: toNumber(
      duration,
      ControlDurationProps.min,
      ControlDurationProps.max,
      ControlDurationDefault
    ),
  };
}

function read(): Map<string, unknown> {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    if (!Array.isArray(raw)) return new Map();
    return new Map(
      raw.filter((e): e is [string, unknown] => Array.isArray(e) && typeof e[0] === 'string')
    );
  } catch {
    return new Map();
  }
}

/** Storage key for a block's combined control, or for one shocker's card inside it. */
export function controlKey(widgetId: string, shockerId?: string): string {
  return shockerId ? `${widgetId}:${shockerId}` : widgetId;
}

/** The remembered values, or the defaults. Always within the control's range. */
export function recallControl(key: string): ControlValues {
  return toValues(pending.get(key) ?? read().get(key));
}

export function rememberControl(key: string, values: ControlValues): void {
  const next = toValues(values);
  const known = recallControl(key);
  if (known.intensity === next.intensity && known.duration === next.duration) return;
  pending.set(key, next);
  clearTimeout(timer);
  timer = setTimeout(flushControlMemory, WRITE_DELAY_MS);
}

/** Writes pending values now. Re-reads first, so other tabs' blocks are kept. */
export function flushControlMemory(): void {
  clearTimeout(timer);
  if (pending.size === 0) return;
  const stored = read();
  for (const [key, values] of pending) {
    // Re-insert at the end: the order doubles as "least recently used first".
    stored.delete(key);
    stored.set(key, values);
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...stored].slice(-MAX_REMEMBERED)));
    pending.clear();
  } catch {
    // Storage can be full or blocked; the values then last until the page is closed.
  }
}
