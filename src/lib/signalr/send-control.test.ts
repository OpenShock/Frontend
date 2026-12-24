import { beforeEach, describe, expect, it, vi } from 'vitest';

const conn = vi.hoisted(() => ({ send: vi.fn(), invoke: vi.fn() }));
const state = vi.hoisted(() => ({ value: 'Connected' }));

vi.mock('#lib/signalr/user.svelte.js', () => ({
  getConnection: () => conn,
  getConnectionState: () => state.value,
}));
vi.mock('svelte-sonner', () => ({ toast: { error: vi.fn() } }));

import { toast } from 'svelte-sonner';
import { ControlType } from './models/ControlType';
import { sendControls, sendStop, stopBeforePause } from './send-control';

beforeEach(() => {
  vi.clearAllMocks();
  conn.send.mockResolvedValue(undefined);
  conn.invoke.mockResolvedValue(undefined);
  state.value = 'Connected';
});

const command = (id: string) => ({ id, type: ControlType.Vibrate, intensity: 10, duration: 1 });

describe('sendControls', () => {
  it('sends one batch', () => {
    expect(sendControls([command('a'), command('b')])).toBe(true);
    expect(conn.send).toHaveBeenCalledOnce();
  });

  it('sends nothing and says so while disconnected', () => {
    state.value = 'Reconnecting';
    expect(sendControls([command('a')])).toBe(false);
    expect(sendStop(['a'])).toBe(false);
    expect(conn.send).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledTimes(2);
  });

  it('reports a failed send', async () => {
    conn.send.mockRejectedValue(new Error('closed'));
    sendControls([command('a')]);
    await vi.waitFor(() => expect(toast.error).toHaveBeenCalledOnce());
  });
});

describe('sendStop', () => {
  it('sends each shocker separately, so one rejection cannot block the rest', () => {
    sendStop(['a', 'b']);
    expect(conn.send.mock.calls.map((c) => c[1])).toEqual([
      [{ id: 'a', type: ControlType.Stop, intensity: 0, duration: 300 }],
      [{ id: 'b', type: ControlType.Stop, intensity: 0, duration: 300 }],
    ]);
  });
});

describe('stopBeforePause', () => {
  it('waits for the server, but not forever, and never throws', async () => {
    vi.useFakeTimers();
    conn.invoke.mockReturnValue(new Promise(() => {}));
    const done = vi.fn();
    const waiting = stopBeforePause('a').then(done);
    await vi.advanceTimersByTimeAsync(500);
    expect(done).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(600);
    await waiting;
    vi.useRealTimers();

    conn.invoke.mockRejectedValue(new Error('closed'));
    await expect(stopBeforePause('a')).resolves.toBeUndefined();
  });
});
