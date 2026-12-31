import { describe, expect, it } from 'vitest';
import { latestRequest } from './latest-request';

/** A load whose calls are finished by hand, in any order. */
function setup() {
  const applied: string[] = [];
  const calls: { signal: AbortSignal; finish: (v: string) => void; fail: (e: Error) => void }[] =
    [];
  const load = latestRequest(async (signal) => {
    const value = await new Promise<string>((finish, fail) => calls.push({ signal, finish, fail }));
    if (!signal.aborted) applied.push(value);
  });
  return { applied, calls, load };
}

describe('latestRequest', () => {
  it('aborts the earlier call and only applies the newest', async () => {
    const { applied, calls, load } = setup();
    const both = Promise.all([load(), load()]);
    expect(calls.map((c) => c.signal.aborted)).toEqual([true, false]);
    calls[1].finish('new');
    calls[0].finish('old');
    await both;
    expect(applied).toEqual(['new']);
  });

  it('makes an aborted call wait for the newest', async () => {
    const { applied, calls, load } = setup();
    const first = load().then(() => [...applied]);
    void load();
    calls[0].fail(new Error('aborted'));
    await Promise.resolve();
    calls[1].finish('new');
    expect(await first).toEqual(['new']);
  });

  it('passes on the error of the newest call, and works again afterwards', async () => {
    const { applied, calls, load } = setup();
    const failed = load();
    calls[0].fail(new Error('offline'));
    await expect(failed).rejects.toThrow('offline');
    const next = load();
    calls[1].finish('new');
    await next;
    expect(applied).toEqual(['new']);
  });
});
