import { ControlType } from '#lib/signalr/models/ControlType.js';
import { canSendControls, sendControls, sendStop } from '#lib/signalr/send-control.js';
import { onlineHubs } from '#lib/state/hubs-state.svelte.js';
import { untrack } from 'svelte';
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

/**
 * Reactive state and commands for driving several shockers as one. Create it while a component
 * initializes.
 */
export class GroupControl {
  #shockers: () => CatalogShocker[];
  /** When the last command sent to each shocker ends, in epoch milliseconds. */
  // eslint-disable-next-line svelte/prefer-svelte-reactivity -- never read by the UI
  #runningUntil = new Map<string, number>();

  constructor(shockers: () => CatalogShocker[]) {
    this.#shockers = shockers;

    // Stop only reaches the current shockers, so one that leaves while it's running is stopped now.
    $effect(() => {
      // eslint-disable-next-line svelte/prefer-svelte-reactivity -- local to this run
      const ids = new Set(shockers().map((s) => s.id));
      const left = [...this.#runningUntil].filter(([id]) => !ids.has(id));
      for (const [id] of left) this.#runningUntil.delete(id);
      const running = left.filter(([, until]) => until > Date.now()).map(([id]) => id);
      if (running.length > 0) untrack(() => sendStop(running));
    });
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

  /**
   * Sends a command to all ready shockers that allow it, within each one's limits. Returns for how
   * many seconds the longest of them runs, or false when nothing was sent.
   */
  send(type: ControlType, intensity: number, duration: number): number | false {
    // Whatever changed since the command was sent, Stop is attempted for every shocker.
    if (type === ControlType.Stop) {
      if (!sendStop(this.#shockers().map((s) => s.id))) return false;
      this.#runningUntil.clear();
      return 0;
    }

    // Paused shockers must be left out: the server rejects the whole batch if one is included.
    const targets = this.ready.filter((s) => permits(s, type));
    if (targets.length === 0) return false;
    const controls = targets.map((s) => ({
      id: s.id,
      type,
      ...clampToLimits(s, intensity, duration),
    }));
    if (!sendControls(controls)) return false;
    for (const c of controls) this.#runningUntil.set(c.id, Date.now() + c.duration * 1000);
    return Math.max(...controls.map((c) => c.duration));
  }
}
