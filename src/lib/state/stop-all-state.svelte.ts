let count = $state(0);

/**
 * Counts "stop everything" presses. Control buttons watch it to drop their running state, which
 * they otherwise keep until the command they sent would have ended.
 */
export const stopAllState = {
  get count() {
    return count;
  },
};

export function announceStopAll() {
  count++;
}
