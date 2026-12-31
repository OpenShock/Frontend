import type { OwnerShockerResponse } from '#lib/api/index.js';
import { shockerListSharedShockers } from '#lib/api/index.js';
import { handleApiError } from '#lib/errorhandling/apiErrorHandling.js';
import { latestRequest } from '#lib/utils/latest-request.js';

let sharedHubs = $state<OwnerShockerResponse[]>([]);
let loaded = $state(false);
let failed = $state(false);

export const sharedHubsState = {
  get value() {
    return sharedHubs;
  },
  /** Whether `value` reflects the server yet, so an empty list can be told apart from "not fetched". */
  get loaded() {
    return loaded;
  },
  /** Whether the most recent fetch failed. */
  get failed() {
    return failed;
  },
};

export const refreshSharedHubs = latestRequest(async (signal) => {
  failed = false;
  try {
    const { data } = await shockerListSharedShockers({ signal });
    if (signal.aborted) return;
    if (!data) throw new Error('Failed to fetch shared devices');
    sharedHubs = data;
    loaded = true;
  } catch (error) {
    if (signal.aborted) return;
    failed = true;
    handleApiError(error);
    throw error;
  }
});
