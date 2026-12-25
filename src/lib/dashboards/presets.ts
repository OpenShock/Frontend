import {
  ControlDurationDefault,
  ControlDurationProps,
  ControlIntensityDefault,
  ControlIntensityProps,
} from '#lib/constants/ControlConstants.js';

export const PRESET_TYPES = ['Vibrate', 'Shock', 'Sound'] as const;
export type PresetType = (typeof PRESET_TYPES)[number];

/** A one-tap command with fixed values. */
export interface Preset {
  /** Shown instead of the generated label. */
  name: string | null;
  type: PresetType;
  intensity: number;
  /** Seconds. */
  duration: number;
}

export const MAX_PRESETS = 12;
export const PRESET_NAME_MAX_LENGTH = 32;

export function defaultPreset(): Preset {
  return {
    name: null,
    type: 'Vibrate',
    intensity: ControlIntensityDefault,
    duration: ControlDurationDefault,
  };
}

function toRange(raw: unknown, { min, max }: { min: number; max: number }, fallback: number) {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return fallback;
  return Math.min(Math.max(raw, min), max);
}

/** Reads one preset from untrusted data, or null when it isn't one. Values are kept in range. */
export function parsePreset(raw: unknown): Preset | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { name, type, intensity, duration } = raw as Partial<Record<keyof Preset, unknown>>;
  if (!PRESET_TYPES.includes(type as PresetType)) return null;
  const trimmed = typeof name === 'string' ? name.trim().slice(0, PRESET_NAME_MAX_LENGTH) : '';
  return {
    name: trimmed || null,
    type: type as PresetType,
    intensity: Math.round(toRange(intensity, ControlIntensityProps, ControlIntensityDefault)),
    duration: Math.round(toRange(duration, ControlDurationProps, ControlDurationDefault) * 10) / 10,
  };
}

export function parsePresets(raw: unknown): Preset[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map(parsePreset)
    .filter((p): p is Preset => p !== null)
    .slice(0, MAX_PRESETS);
}
