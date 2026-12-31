import type { LogEntryWithHub } from '#lib/api/index.js';
import type { ControlLog } from '#lib/signalr/models/ControlLog.js';
import type { ControlLogSender } from '#lib/signalr/models/ControlLogSender.js';
import { ControlType } from '#lib/signalr/models/ControlType.js';
import type { LiveControlActivity } from '#lib/signalr/models/LiveControlActivity.js';
import type { TimeoutHandle } from '#lib/types/WAPI.js';
import { SvelteMap } from 'svelte/reactivity';

export interface ControlActivityEntry {
  shockerId: string;
  shockerName: string;
  by: { name: string; image: string };
  type: ControlType;
  intensity: number;
  /** In milliseconds, null while live control is still going. */
  duration: number | null;
  at: Temporal.Instant;
}

// The server repeats running live control every second, so a few missed updates mean it's over.
const LIVE_TIMEOUT_MS = 3000;

/** Tracks who is controlling the user's shockers right now, and the last shock they received. */
export class ControlActivity {
  #active = new SvelteMap<string, ControlActivityEntry>();
  // eslint-disable-next-line svelte/prefer-svelte-reactivity -- never read by the UI
  #timers = new Map<string, TimeoutHandle>();
  // eslint-disable-next-line svelte/prefer-svelte-reactivity -- never read by the UI
  #endedLive = new Map<string, Temporal.Instant>();
  #lastShock = $state.raw<ControlActivityEntry | null>(null);

  /** Commands and live control still running, at most one per shocker. */
  get active(): ControlActivityEntry[] {
    return [...this.#active.values()];
  }

  get lastShock(): ControlActivityEntry | null {
    return this.#lastShock;
  }

  /** Takes the last shock from the log history, unless a newer one already arrived live. */
  seed(logs: LogEntryWithHub[]) {
    const shock = logs.find((log) => log.type === 'Shock');
    if (!shock) return;
    this.#offerShock({
      shockerId: shock.shockerId,
      shockerName: shock.shockerName,
      by: {
        name: shock.controlledBy.customName ?? shock.controlledBy.name,
        image: shock.controlledBy.image,
      },
      type: ControlType.Shock,
      intensity: shock.intensity,
      duration: shock.duration,
      at: shock.createdOn,
    });
  }

  handle(sender: ControlLogSender, log: ControlLog) {
    const entry: ControlActivityEntry = {
      shockerId: log.shocker.id,
      shockerName: log.shocker.name,
      by: { name: sender.customName ?? sender.name, image: sender.image },
      type: log.type,
      intensity: log.intensity,
      duration: log.duration,
      at: Temporal.Instant.from(log.executedAt),
    };
    if (log.type === ControlType.Shock) this.#offerShock(entry);

    const current = this.#active.get(entry.shockerId);

    // Live bursts are logged once they have ended.
    if (log.liveControl) {
      this.#endedLive.set(entry.shockerId, entry.at);
      // A newer burst may already be running.
      if (current?.duration === null && Temporal.Instant.compare(current.at, entry.at) <= 0) {
        this.#end(entry.shockerId);
      }
      return;
    }

    if (log.type === ControlType.Stop || log.duration <= 0) {
      // Stopping a command doesn't end live control.
      if (current?.duration !== null) this.#end(entry.shockerId);
      return;
    }
    // Counted from arrival, since the server's clock may differ from ours.
    this.#start(entry, log.duration);
  }

  handleLive(sender: ControlLogSender, shockers: LiveControlActivity[]) {
    for (const { shocker, type, intensity, startedAt } of shockers) {
      const at = Temporal.Instant.from(startedAt);
      // Messages can arrive out of order, so this one may be older than the end of its burst.
      const ended = this.#endedLive.get(shocker.id);
      if (ended && Temporal.Instant.compare(at, ended) <= 0) continue;

      this.#start(
        {
          shockerId: shocker.id,
          shockerName: shocker.name,
          by: { name: sender.customName ?? sender.name, image: sender.image },
          type,
          intensity,
          duration: null,
          at,
        },
        LIVE_TIMEOUT_MS
      );
    }
  }

  destroy() {
    for (const timer of this.#timers.values()) clearTimeout(timer);
    this.#timers.clear();
    this.#active.clear();
  }

  #offerShock(entry: ControlActivityEntry) {
    if (this.#lastShock && Temporal.Instant.compare(entry.at, this.#lastShock.at) < 0) return;
    this.#lastShock = entry;
  }

  /** Replaces whatever the shocker was doing. */
  #start(entry: ControlActivityEntry, durationMs: number) {
    clearTimeout(this.#timers.get(entry.shockerId));
    this.#active.set(entry.shockerId, entry);
    this.#timers.set(
      entry.shockerId,
      setTimeout(() => this.#end(entry.shockerId), durationMs)
    );
  }

  #end(shockerId: string) {
    clearTimeout(this.#timers.get(shockerId));
    this.#timers.delete(shockerId);
    this.#active.delete(shockerId);
  }
}
