import { m } from '#lib/paraglide/messages.js';
import type { Control } from '#lib/signalr/models/Control.js';
import { ControlType } from '#lib/signalr/models/ControlType.js';
import { serializeControlMessages } from '#lib/signalr/serializers/Control.js';
import { getConnection, getConnectionState } from '#lib/signalr/user.svelte.js';
import { HubConnectionState } from '@microsoft/signalr';
import { toast } from 'svelte-sonner';

/** Shortest duration the server accepts, in seconds. Stop ignores it, but it's still validated. */
const STOP_DURATION_SECONDS = 0.3;
/** How long pausing may be held up by the Stop that goes before it. */
const STOP_TIMEOUT_MS = 1000;

/** Whether commands can currently reach the server. Reactive. */
export function canSendControls(): boolean {
  return getConnection() !== null && getConnectionState() === HubConnectionState.Connected;
}

function reportSendFailure(error?: unknown) {
  if (error) console.error('Failed to send control command', error);
  toast.error(m.control_send_failed());
}

/** Sends commands as one batch. Returns false, after telling the user, when nothing could be sent. */
export function sendControls(controls: Control[]): boolean {
  const conn = getConnection();
  if (!conn || !canSendControls()) {
    reportSendFailure();
    return false;
  }
  serializeControlMessages(conn, controls).catch(reportSendFailure);
  return true;
}

function stopControl(id: string): Control {
  return { id, type: ControlType.Stop, intensity: 0, duration: STOP_DURATION_SECONDS };
}

/**
 * Stops shockers, one message each. The server rejects a whole batch when a single shocker in it is
 * paused or no longer shared, and that must never keep the others from stopping.
 */
export function sendStop(shockerIds: Iterable<string>): boolean {
  const conn = getConnection();
  if (!conn || !canSendControls()) {
    reportSendFailure();
    return false;
  }
  Promise.all([...shockerIds].map((id) => serializeControlMessages(conn, [stopControl(id)]))).catch(
    reportSendFailure
  );
  return true;
}

/**
 * Stops a shocker and waits until the server has handled it. Needed before pausing: a paused shocker
 * refuses every command, Stop included. Never throws and gives up after a moment, so a bad
 * connection can't prevent the pause itself.
 */
export async function stopBeforePause(shockerId: string): Promise<void> {
  const conn = getConnection();
  if (!conn || !canSendControls()) return;
  const { id, type, intensity, duration } = stopControl(shockerId);
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      conn.invoke('ControlV2', [{ id, type, intensity, duration: duration * 1000 }], null),
      new Promise((resolve) => (timer = setTimeout(resolve, STOP_TIMEOUT_MS))),
    ]);
  } catch (error) {
    console.error('Failed to stop shocker before pausing', error);
  } finally {
    clearTimeout(timer);
  }
}
