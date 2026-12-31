<script lang="ts" module>
  import type { ControlStatsResponse } from '#lib/api/index.js';

  // Several stats blocks usually show the same range, so they share one request.
  const CACHE_MS = 30_000;
  // eslint-disable-next-line svelte/prefer-svelte-reactivity -- never read reactively
  const cache = new Map<string, { at: number; response: Promise<ControlStatsResponse> }>();
</script>

<script lang="ts">
  import { fetchControlStats } from '#lib/api/control-stats.js';
  import { m } from '#lib/paraglide/messages.js';
  import { addShockEventListener, removeShockEventListener } from '#lib/signalr/handlers/Log.js';
  import { formatStatDuration, summarizeByType } from '#lib/utils/controlStats.js';
  import { PageError } from '@openshock/svelte-core/components';
  import { Button } from '@openshock/svelte-core/components/ui/button';
  import { Skeleton } from '@openshock/svelte-core/components/ui/skeleton';
  import { onMount } from 'svelte';
  import { controlTypeColors, controlTypeLabels } from '../shockers/stats/colors';

  interface Props {
    /** Own shockers to add up. */
    shockerIds: string[];
  }

  let { shockerIds }: Props = $props();

  const ranges = [7, 30, 90];
  /** New activity is picked up this long after its first command, so a burst causes few requests. */
  const REFRESH_DELAY_MS = 5000;

  let days = $state(30);
  let stats = $state.raw<ControlStatsResponse | null>(null);
  let failed = $state(false);
  let token = 0;

  function request(range: number): Promise<ControlStatsResponse> {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    const load = (zone: string) => {
      const to = Temporal.Now.plainDateISO(zone);
      return fetchControlStats({ tz: zone, from: to.subtract({ days: range - 1 }), to });
    };
    // The server may not know the browser's time zone.
    return load(tz).catch((error) => (tz === 'UTC' ? Promise.reject(error) : load('UTC')));
  }

  async function load(range: number, fresh = false) {
    const own = ++token;
    const key = String(range);
    let entry = cache.get(key);
    if (!entry || Date.now() - entry.at > (fresh ? 1000 : CACHE_MS)) {
      entry = { at: Date.now(), response: request(range) };
      cache.set(key, entry);
    }
    try {
      const response = await entry.response;
      if (own !== token) return;
      stats = response;
      failed = false;
    } catch (error) {
      if (cache.get(key) === entry) cache.delete(key);
      if (own !== token) return;
      console.error('Failed to load dashboard statistics', error);
      failed = true;
    }
  }

  $effect(() => void load(days));

  function selectRange(range: number) {
    if (range === days) return;
    days = range;
    // What is shown belongs to the previous range.
    stats = null;
    failed = false;
  }

  onMount(() => {
    const id = crypto.randomUUID();
    let timer: ReturnType<typeof setTimeout> | undefined;
    addShockEventListener(id, null, (_sender, log) => {
      if (!shockerIds.includes(log.shocker.id)) return;
      timer ??= setTimeout(() => {
        timer = undefined;
        void load(days, true);
      }, REFRESH_DELAY_MS);
    });
    return () => {
      removeShockEventListener(id);
      clearTimeout(timer);
    };
  });

  const summaries = $derived(
    summarizeByType(
      (stats?.received.shockers ?? [])
        .filter((s) => s.shockerId !== null && shockerIds.includes(s.shockerId))
        .flatMap((s) => s.stats)
    )
  );
  const numberFormat = new Intl.NumberFormat();
</script>

<div class="flex flex-col gap-2 p-3">
  <div class="flex gap-1">
    {#each ranges as range (range)}
      <Button
        variant={days === range ? 'secondary' : 'ghost'}
        size="xs"
        aria-pressed={days === range}
        onclick={() => selectRange(range)}
      >
        {m.dashboards_stats_days({ count: range })}
      </Button>
    {/each}
  </div>

  {#if failed}
    <PageError
      message={m.dashboards_stats_failed()}
      onRetry={() => load(days, true)}
      class="py-4"
    />
  {:else if !stats}
    {#each { length: 3 } as _, i (i)}<Skeleton class="h-10 w-full" />{/each}
  {:else}
    <ul class="flex flex-col divide-y">
      {#each summaries as summary (summary.type)}
        <li class="flex items-center gap-2 py-2 text-sm">
          <span
            class="size-2.5 shrink-0 rounded-full bg-(--light) dark:bg-(--dark)"
            style="--light: {controlTypeColors[summary.type].light}; --dark: {controlTypeColors[
              summary.type
            ].dark}"
          ></span>
          <span class="min-w-0 flex-1 truncate">{controlTypeLabels[summary.type]()}</span>
          <span class="text-muted-foreground text-xs tabular-nums">
            {formatStatDuration(summary.durationMs)}
            {#if summary.count > 0}
              · <span title={m.shocker_stats_avg_intensity()}>
                ⌀ {Math.round(summary.averageIntensity)}%
              </span>
            {/if}
          </span>
          <span class="text-lg font-semibold tabular-nums">
            {numberFormat.format(summary.count)}
          </span>
        </li>
      {/each}
    </ul>
  {/if}
</div>
