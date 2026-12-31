import { ControlType } from '#lib/signalr/models/ControlType.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { addLiveControlListener, handleSignalrLiveControlActive } from './LiveControlActive';

const sender = {
  connectionId: 'c',
  additionalItems: {},
  id: 'u',
  name: 'Alex',
  image: '',
  customName: null,
};
const activity = {
  shocker: { id: 's1', name: 'Left' },
  type: ControlType.Shock,
  intensity: 20,
  startedAt: '2026-01-01T12:00:00Z',
};

afterEach(() => vi.restoreAllMocks());

describe('handleSignalrLiveControlActive', () => {
  it('calls listeners until they unsubscribe', () => {
    const listener = vi.fn();
    const remove = addLiveControlListener(listener);
    handleSignalrLiveControlActive(sender, [activity]);
    expect(listener).toHaveBeenCalledExactlyOnceWith(sender, [activity]);
    remove();
    handleSignalrLiveControlActive(sender, [activity]);
    expect(listener).toHaveBeenCalledOnce();
  });

  it.each([
    ['sender', null, [activity]],
    ['list', sender, activity],
    ['type', sender, [{ ...activity, type: 9 }]],
    ['shocker', sender, [{ ...activity, shocker: null }]],
    ['start', sender, [{ ...activity, startedAt: undefined }]],
  ])('drops a payload with an invalid %s', (_name, from, shockers) => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const listener = vi.fn();
    const remove = addLiveControlListener(listener);
    handleSignalrLiveControlActive(from, shockers);
    remove();
    expect(listener).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledOnce();
  });
});
