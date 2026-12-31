import { isControlLogSender, type ControlLogSender } from '#lib/signalr/models/ControlLogSender.js';
import {
  isLiveControlActivity,
  type LiveControlActivity,
} from '#lib/signalr/models/LiveControlActivity.js';

export type LiveControlListener = (
  sender: ControlLogSender,
  shockers: LiveControlActivity[]
) => void;

const listeners = new Set<LiveControlListener>();

/** Calls back about once a second while somebody live controls the user's shockers. */
export function addLiveControlListener(listener: LiveControlListener): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function handleSignalrLiveControlActive(sender: unknown, shockers: unknown) {
  if (
    !isControlLogSender(sender) ||
    !Array.isArray(shockers) ||
    !shockers.every(isLiveControlActivity)
  ) {
    // No toast, this would repeat every second
    console.error('Received invalid SignalR live control payload', sender, shockers);
    return;
  }

  for (const listener of listeners) listener(sender, shockers);
}
