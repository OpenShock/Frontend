import { m } from '#lib/paraglide/messages.js';
import { HubUpdateType, isHubUpdateType } from '#lib/signalr/models/HubUpdateType.js';
import { notifyHubPaired, ownHubs, refreshOwnHubs } from '#lib/state/hubs-state.svelte.js';
import { refreshSharedHubs, sharedHubsState } from '#lib/state/shared-hubs-state.svelte.js';
import { isString } from '@openshock/svelte-core/typeguards';
import { toast } from 'svelte-sonner';

export function handleSignalrDeviceUpdate(deviceId: unknown, updateType: unknown) {
  if (!isString(deviceId) || !isHubUpdateType(updateType)) {
    console.error('Received invalid SignalR DeviceUpdate event', deviceId, updateType);
    toast.error(m.signalr_invalid_update());
    return;
  }

  // Pairing doesn't change the hub list; just notify any open pair-code dialog.
  if (updateType === HubUpdateType.HubPaired) {
    notifyHubPaired(deviceId);
    return;
  }

  refreshOwnHubs();

  // Also sent when someone changes a hub they share with us, e.g. pauses a shocker. Pages that never
  // needed the shared list don't have to load it. The store reports its own errors.
  if (sharedHubsState.loaded && !ownHubs.has(deviceId)) refreshSharedHubs().catch(() => {});
}
