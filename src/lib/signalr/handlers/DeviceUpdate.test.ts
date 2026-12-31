import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockRefreshOwnHubs = vi.hoisted(() => vi.fn());
const mockRefreshSharedHubs = vi.hoisted(() => vi.fn(() => Promise.resolve()));
const mockOwnHubs = vi.hoisted(() => new Map<string, unknown>());
const mockShared = vi.hoisted(() => ({ loaded: false }));

vi.mock('#lib/state/hubs-state.svelte.js', () => ({
  refreshOwnHubs: mockRefreshOwnHubs,
  ownHubs: mockOwnHubs,
}));

vi.mock('#lib/state/shared-hubs-state.svelte.js', () => ({
  refreshSharedHubs: mockRefreshSharedHubs,
  sharedHubsState: mockShared,
}));

vi.mock('svelte-sonner', () => ({ toast: { error: vi.fn() } }));

import { toast } from 'svelte-sonner';
import { handleSignalrDeviceUpdate } from './DeviceUpdate';

beforeEach(() => {
  mockRefreshOwnHubs.mockClear();
  mockRefreshSharedHubs.mockClear();
  mockOwnHubs.clear();
  mockShared.loaded = false;
  vi.mocked(toast.error).mockClear();
});

describe('handleSignalrDeviceUpdate', () => {
  it('calls refreshOwnHubs for a valid HubUpdated event', () => {
    handleSignalrDeviceUpdate('hub-1', 1 /* HubUpdated */);
    expect(mockRefreshOwnHubs).toHaveBeenCalledOnce();
  });

  it('calls refreshOwnHubs for HubCreated', () => {
    handleSignalrDeviceUpdate('hub-1', 0 /* HubCreated */);
    expect(mockRefreshOwnHubs).toHaveBeenCalledOnce();
  });

  it('calls refreshOwnHubs for HubDeleted', () => {
    handleSignalrDeviceUpdate('hub-1', 3 /* HubDeleted */);
    expect(mockRefreshOwnHubs).toHaveBeenCalledOnce();
  });

  it('calls refreshOwnHubs for HubShockersUpdate', () => {
    handleSignalrDeviceUpdate('hub-1', 2 /* HubShockersUpdate */);
    expect(mockRefreshOwnHubs).toHaveBeenCalledOnce();
  });

  it('refreshes loaded shares when a hub that is not our own changes', () => {
    mockShared.loaded = true;
    handleSignalrDeviceUpdate('hub-1', 2 /* HubShockersUpdate */);
    expect(mockRefreshSharedHubs).toHaveBeenCalledOnce();
  });

  it('leaves shares alone for own hubs, and when they were never loaded', () => {
    handleSignalrDeviceUpdate('hub-1', 2);
    mockShared.loaded = true;
    mockOwnHubs.set('hub-1', {});
    handleSignalrDeviceUpdate('hub-1', 2);
    expect(mockRefreshSharedHubs).not.toHaveBeenCalled();
  });

  it('shows toast.error and skips refresh for invalid deviceId (number)', () => {
    handleSignalrDeviceUpdate(42, 1);
    expect(vi.mocked(toast.error)).toHaveBeenCalled();
    expect(mockRefreshOwnHubs).not.toHaveBeenCalled();
  });

  it('shows toast.error and skips refresh for invalid updateType', () => {
    handleSignalrDeviceUpdate('hub-1', 999);
    expect(vi.mocked(toast.error)).toHaveBeenCalled();
    expect(mockRefreshOwnHubs).not.toHaveBeenCalled();
  });

  it('shows toast.error when both arguments are invalid', () => {
    handleSignalrDeviceUpdate(null, null);
    expect(vi.mocked(toast.error)).toHaveBeenCalled();
    expect(mockRefreshOwnHubs).not.toHaveBeenCalled();
  });
});
