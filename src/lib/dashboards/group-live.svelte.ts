import { ControlType } from '#lib/signalr/models/ControlType.js';
import {
  LiveConnectionState,
  LiveShockerState,
  getLiveConnection,
  startShockerLiveControl,
  stopShockerLiveControl,
} from '#lib/state/live-control-state.svelte.js';
import { onDestroy, untrack } from 'svelte';
import { type CatalogShocker, allowsLive } from './catalog';
import { isHubOnline, permits } from './group-control.svelte';

/**
 * Drives several shockers live with one slider. Create it while a component initializes; it stops
 * by itself when that component is removed. Stopping also ends shockers it started that were stopped
 * and started again on their own since: ending too much is safer than leaving one running.
 */
export class GroupLive {
  #source: () => CatalogShocker[];
  /** Shockers this group switched to live. Ones that already were before are left running. */
  #started: { hubId: string; id: string }[] = [];

  /** What the slider edits; copied to every member while it is held. */
  readonly lead = new LiveShockerState();
  active = $state(false);

  // Paused ones are included, so they can be let go of.
  #shockers = $derived.by(() => this.#source().filter(allowsLive));
  #members = $derived.by(() =>
    this.#shockers.flatMap((shocker) => {
      const connection = getLiveConnection(shocker.hubId);
      const state = connection?.getShockerState(shocker.id);
      return connection && state?.isLive ? [{ shocker, connection, state }] : [];
    })
  );

  /** Whether any shocker allows live control at all. */
  available = $derived.by(() => this.#shockers.length > 0);
  canStart = $derived.by(() => this.#shockers.some((s) => !s.isPaused && isHubOnline(s)));
  connecting = $derived.by(
    () =>
      this.active &&
      !this.#members.some((x) => x.connection.state === LiveConnectionState.Connected)
  );
  disabledTypes = $derived.by<Partial<Record<ControlType, boolean>>>(() => ({
    [ControlType.Sound]: !this.#shockers.some((s) => permits(s, ControlType.Sound)),
    [ControlType.Vibrate]: !this.#shockers.some((s) => permits(s, ControlType.Vibrate)),
    [ControlType.Shock]: !this.#shockers.some((s) => permits(s, ControlType.Shock)),
  }));

  constructor(shockers: () => CatalogShocker[]) {
    this.#source = shockers;

    $effect(() => {
      if (!this.lead.isDragging) return;
      const { intensity, type } = this.lead;
      for (const { shocker, connection, state } of this.#members) {
        if (shocker.isPaused || !permits(shocker, type)) {
          // Paused meanwhile, or switched to a type it doesn't allow: end what it was doing. Once
          // it's no longer held nothing is sent for it, so the final zero has to go out here.
          untrack(() => {
            if (state.isDragging) connection.sendFrame(shocker.id, 0, state.type);
          });
          state.isDragging = false;
          state.intensity = 0;
          continue;
        }
        state.type = type;
        state.intensity = Math.min(intensity, shocker.limits.intensity ?? 100);
        state.isDragging = true;
      }
    });

    // Everyone left (connection lost, stopped elsewhere): go back to the normal controls.
    $effect(() => {
      if (this.active && this.#members.length === 0) untrack(() => this.stop());
    });

    onDestroy(() => this.stop());
  }

  release = () => {
    for (const { shocker, connection, state } of untrack(() => this.#members)) {
      state.isDragging = false;
      state.intensity = 0;
      connection.sendFrame(shocker.id, 0, state.type);
    }
  };

  start() {
    this.active = true;
    this.lead.type =
      [this.lead.type, ControlType.Vibrate, ControlType.Sound, ControlType.Shock].find(
        (type) => !this.disabledTypes[type]
      ) ?? this.lead.type;
    for (const s of this.#shockers) {
      if (s.isPaused || !isHubOnline(s)) continue;
      if (getLiveConnection(s.hubId)?.getShockerState(s.id)?.isLive) continue;
      this.#started.push({ hubId: s.hubId, id: s.id });
      void startShockerLiveControl(s.hubId, s.id);
    }
  }

  stop() {
    if (!this.active) return;
    this.lead.isDragging = false;
    this.lead.intensity = 0;
    this.release();
    for (const { hubId, id } of this.#started) stopShockerLiveControl(hubId, id);
    this.#started = [];
    this.active = false;
  }
}
