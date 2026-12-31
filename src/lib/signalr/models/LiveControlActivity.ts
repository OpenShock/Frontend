import { HasNumber, HasString, isObject } from '@openshock/svelte-core/typeguards';
import { isControlType, type ControlType } from './ControlType';

/** A shocker that is being live controlled right now. */
export interface LiveControlActivity {
  shocker: { id: string; name: string };
  type: ControlType;
  intensity: number;
  /** Equals `executedAt` of the log sent once the burst ends. */
  startedAt: string;
}

export function isLiveControlActivity(value: unknown): value is LiveControlActivity {
  return (
    isObject(value) &&
    Object.hasOwn(value, 'shocker') &&
    Object.hasOwn(value, 'type') &&
    HasNumber(value, 'intensity') &&
    HasString(value, 'startedAt') &&
    isObject(value.shocker) &&
    HasString(value.shocker, 'id') &&
    HasString(value.shocker, 'name') &&
    isControlType(value.type)
  );
}
