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

function fromHistory(log: LogEntryWithHub): ControlActivityEntry {
  return {
    shockerId: log.shockerId,
    shockerName: log.shockerName,
    by: {
      name: log.controlledBy.customName ?? log.controlledBy.name,
      image: log.controlledBy.image,
    },
    type: ControlType[log.type],
    intensity: log.intensity,
    duration: log.duration,
    at: log.createdOn,
  };
}

function keepLatest(map: Map<string, Temporal.Instant>, key: string, at: Temporal.Instant) {
  const known = map.get(key);
  if (!known || Temporal.Instant.compare(at, known) > 0) map.set(key, at);
}

/** Tracks who is controlling the user's shockers right now, and the last shock they received. */
export class ControlActivity {
  #active = new SvelteMap<string, ControlActivityEntry>();
  // eslint-disable-next-line svelte/prefer-svelte-reactivity -- never read by the UI
  #timers = new Map<string, TimeoutHandle>();
  // eslint-disable-next-line svelte/prefer-svelte-reactivity -- never read by the UI
  #endedLive = new Map<string, Temporal.Instant>();
  // eslint-disable-next-line svelte/prefer-svelte-reactivity -- never read by the UI
  #lastCommand = new Map<string, Temporal.Instant>();
  #lastShock = $state.raw<ControlActivityEntry | null>(null);

  /** Commands and live control still running, at most one per shocker. */
  get active(): ControlActivityEntry[] {
    return [...this.#active.values()];
  }

  get lastShock(): ControlActivityEntry | null {
    return this.#lastShock;
  }

  /**
   * Catches up from the log history, newest first: the last shock and commands that are still
   * running. Anything newer that already arrived live is kept.
   */
  seed(logs: LogEntryWithHub[]) {
    const shock = logs.find((log) => log.type === 'Shock');
    if (shock) this.#offerShock(fromHistory(shock));

    // eslint-disable-next-line svelte/prefer-svelte-reactivity -- local to this call
    const seen = new Set<string>();
    for (const log of logs) {
      // Only the newest entry of a shocker can still be running, it replaced any earlier one.
      if (seen.has(log.shockerId)) continue;
      seen.add(log.shockerId);
      // Live control is logged once it has ended.
      if (log.liveControl || this.#isSuperseded(log.shockerId, log.createdOn)) continue;

      const elapsed = Date.now() - log.createdOn.epochMilliseconds;
      // A server clock ahead of ours must not make it run longer than it was sent for.
      this.#command(fromHistory(log), Math.min(log.duration, log.duration - elapsed));
    }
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

    // Live bursts are logged once they have ended.
    if (log.liveControl) {
      keepLatest(this.#endedLive, entry.shockerId, entry.at);
      const current = this.#active.get(entry.shockerId);
      // Also ends a command the burst replaced, but something newer may already be running.
      if (current && Temporal.Instant.compare(current.at, entry.at) <= 0) {
        this.#end(entry.shockerId);
      }
      return;
    }

    // Counted from arrival, since the server's clock may differ from ours.
    this.#command(entry, log.duration);
  }

  handleLive(sender: ControlLogSender, shockers: LiveControlActivity[]) {
    for (const { shocker, type, intensity, startedAt } of shockers) {
      const at = Temporal.Instant.from(startedAt);
      // Messages can arrive out of order, so this one may be older than the end of its burst.
      const ended = this.#endedLive.get(shocker.id);
      if (ended && Temporal.Instant.compare(at, ended) <= 0) continue;
      const current = this.#active.get(shocker.id);
      if (current?.duration === null && Temporal.Instant.compare(at, current.at) < 0) continue;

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

  /** Whether something that started at the same time or later is already known. */
  #isSuperseded(shockerId: string, at: Temporal.Instant): boolean {
    const current = this.#active.get(shockerId);
    return [this.#lastCommand.get(shockerId), this.#endedLive.get(shockerId), current?.at].some(
      (known) => known && Temporal.Instant.compare(at, known) <= 0
    );
  }

  #offerShock(entry: ControlActivityEntry) {
    if (this.#lastShock && Temporal.Instant.compare(entry.at, this.#lastShock.at) < 0) return;
    this.#lastShock = entry;
  }

  #command(entry: ControlActivityEntry, remainingMs: number) {
    keepLatest(this.#lastCommand, entry.shockerId, entry.at);
    if (entry.type === ControlType.Stop || remainingMs <= 0) {
      // Stopping a command doesn't end live control.
      if (this.#active.get(entry.shockerId)?.duration !== null) this.#end(entry.shockerId);
      return;
    }
    this.#start(entry, remainingMs);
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
