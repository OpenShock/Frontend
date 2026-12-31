/**
 * Wraps a load so that only the newest call counts: starting another one aborts the one before, whose
 * caller then waits for the newest instead. `run` must not apply anything once `signal` is aborted.
 */
export function latestRequest(run: (signal: AbortSignal) => Promise<void>): () => Promise<void> {
  let controller: AbortController | undefined;
  let newest: Promise<void> = Promise.resolve();

  async function start(signal: AbortSignal) {
    try {
      await run(signal);
    } catch (error) {
      if (!signal.aborted) throw error;
    }
    if (signal.aborted) await newest;
  }

  return () => {
    controller?.abort();
    controller = new AbortController();
    newest = start(controller.signal);
    return newest;
  };
}
