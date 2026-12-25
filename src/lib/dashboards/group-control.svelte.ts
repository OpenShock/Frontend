import { ControlType } from '#lib/signalr/models/ControlType.js';
import { canSendControls, sendControls, sendStop } from '#lib/signalr/send-control.js';
import { onlineHubs } from '#lib/state/hubs-state.svelte.js';
import { type CatalogShocker, clampToLimits } from './catalog';

export function isHubOnline(shocker: CatalogShocker): boolean {
  return onlineHubs.get(shocker.hubId)?.isOnline ?? false;
}

export function permits(shocker: CatalogShocker, type: ControlType): boolean {
  switch (type) {
    case ControlType.Shock:
      return shocker.permissions.shock;
    case ControlType.Vibrate:
      return shocker.permissions.vibrate;
    case ControlType.Sound:
      return shocker.permissions.sound;
    default:
      return true;
  }
}

/** Reactive state and commands for driving several shockers as one. */
export class GroupControl {
  #shockers: () => CatalogShocker[];

  constructor(shockers: () => CatalogShocker[]) {
    this.#shockers = shockers;
  }

  connected = $derived.by(() => canSendControls());
  /** Shockers a command would reach right now. */
  ready = $derived.by(() => this.#shockers().filter((s) => !s.isPaused && isHubOnline(s)));
  pausedCount = $derived.by(() => this.#shockers().filter((s) => s.isPaused).length);
  offlineCount = $derived.by(() => this.#shockers().length - this.ready.length - this.pausedCount);

  /** Whether at least one ready shocker allows this action. */
  canSend(type: ControlType): boolean {
    return this.connected && this.ready.some((s) => permits(s, type));
  }

  /** Sends a command to all ready shockers that allow it, within each one's limits. */
  send(type: ControlType, intensity: number, duration: number): boolean {
    // Whatever changed since the command was sent, Stop is attempted for every shocker.
    if (type === ControlType.Stop) return sendStop(this.#shockers().map((s) => s.id));

    // Paused shockers must be left out: the server rejects the whole batch if one is included.
    const targets = this.ready.filter((s) => permits(s, type));
    if (targets.length === 0) return false;
    return sendControls(
      targets.map((s) => ({ id: s.id, type, ...clampToLimits(s, intensity, duration) }))
    );
  }
}
