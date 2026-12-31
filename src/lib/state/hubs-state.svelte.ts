import type { DeviceWithShockersResponse } from '#lib/api/index.js';
import { shockerListShockers } from '#lib/api/index.js';
import { handleApiError } from '#lib/errorhandling/apiErrorHandling.js';
import type { OtaUpdateProgressTask } from '#lib/signalr/models/OtaUpdateProgressTask.js';
import { latestRequest } from '#lib/utils/latest-request.js';
import { SvelteMap } from 'svelte/reactivity';

export type OwnHub = DeviceWithShockersResponse;

export type OtaInstallState = {
  id: number;
  version: string;
  task: OtaUpdateProgressTask;
  progress: number;
};

export type OtaResultState = {
  success: boolean;
  message: string;
  /** Set when the hub rolled back to its previous firmware instead of failing outright. */
  rolledBack?: boolean;
};

export class HubOnlineState {
  hubId: string;
  isOnline = $state<boolean>(false);
  firmwareVersion = $state<string | null>(null);
  otaInstall = $state<OtaInstallState | null>(null);
  otaResult = $state<OtaResultState | null>(null);

  constructor(hubId: string, isOnline: boolean, firmwareVersion: string | null) {
    this.hubId = hubId;
    this.isOnline = isOnline;
    this.firmwareVersion = firmwareVersion;
  }
}

export const ownHubs = new SvelteMap<string, OwnHub>();
export const onlineHubs = new SvelteMap<string, HubOnlineState>();

// Incremented each time a hub consumes a pair code (HubUpdateType.HubPaired).
// The pair-code dialog watches this to react once its displayed code is used.
export const hubPairedSignals = new SvelteMap<string, number>();

export function notifyHubPaired(hubId: string) {
  hubPairedSignals.set(hubId, (hubPairedSignals.get(hubId) ?? 0) + 1);
}

// Whether ownHubs reflects the server yet, so an empty map can be told apart from "not fetched".
export const ownHubsStatus = $state<{ loaded: boolean; failed: boolean }>({
  loaded: false,
  failed: false,
});

export const refreshOwnHubs = latestRequest(async (signal) => {
  try {
    const { data } = await shockerListShockers({ signal });
    if (signal.aborted) return;
    if (!data) throw new Error('Failed to fetch devices');

    ownHubs.clear();
    for (const d of data) {
      ownHubs.set(d.id, d);
    }
    ownHubsStatus.loaded = true;
    ownHubsStatus.failed = false;
  } catch (error) {
    if (signal.aborted) return;
    ownHubsStatus.failed = true;
    handleApiError(error);
  }
});
