<script lang="ts">
  import { resolve } from '$app/paths';
  import { shockerGetAllShockerLogs } from '#lib/api/index.js';
  import { controlTypeLabel } from '#lib/i18n/control-type.js';
  import { intlLocale } from '#lib/i18n/intl.js';
  import { m } from '#lib/paraglide/messages.js';
  import { addShockEventListener, removeShockEventListener } from '#lib/signalr/handlers/Log.js';
  import { formatStatDuration } from '#lib/utils/controlStats.js';
  import { formatRelativeInstant } from '#lib/utils/datetime.js';
  import { PageError } from '@openshock/svelte-core/components';
  import { Skeleton } from '@openshock/svelte-core/components/ui/skeleton';
  import { cn } from '@openshock/svelte-core/utils';
  import { onMount } from 'svelte';

  interface Props {
    /** Own shockers to show activity of. */
    shockerIds: string[];
    /** These are all of the user's shockers, so there is nothing to filter by. */
    all: boolean;
    class?: string;
  }

  let { shockerIds, all, class: className }: Props = $props();

  interface Entry {
    id: string;
    shockerName: string;
    by: string;
    type: Parameters<typeof controlTypeLabel>[0];
    intensity: number;
    duration: number;
    at: Temporal.Instant;
  }

  const MAX_ENTRIES = 25;
  const TICK_MS = 15_000;

  let entries = $state.raw<Entry[] | null>(null);
  let failed = $state(false);
  let now = $state.raw(Temporal.Now.instant());
  let token = 0;

  // Compared by value: refreshing the hubs builds new arrays with the same shockers.
  const filter = $derived(all ? '' : shockerIds.join(','));

  async function load(ids: string) {
    const own = ++token;
    failed = false;
    entries = null;
    try {
      const { items } = await shockerGetAllShockerLogs({
        query: { page: 1, pageSize: MAX_ENTRIES, shockerIds: ids ? ids.split(',') : undefined },
      });
      if (own !== token) return;
      now = Temporal.Now.instant();
      entries = items.map((log) => ({
        id: log.id,
        shockerName: log.shockerName,
        by: log.controlledBy.customName ?? log.controlledBy.name,
        type: log.type,
        intensity: log.intensity,
        duration: log.duration,
        at: log.createdOn,
      }));
    } catch (error) {
      if (own !== token) return;
      console.error('Failed to load dashboard logs', error);
      failed = true;
    }
  }

  $effect(() => void load(filter));

  onMount(() => {
    const id = crypto.randomUUID();
    addShockEventListener(id, null, (sender, log) => {
      if (!entries || !shockerIds.includes(log.shocker.id)) return;
      now = Temporal.Now.instant();
      entries = [
        {
          id: crypto.randomUUID(),
          shockerName: log.shocker.name,
          by: sender.customName ?? sender.name,
          type: log.type,
          intensity: log.intensity,
          duration: log.duration,
          at: Temporal.Instant.from(log.executedAt),
        },
        ...entries,
      ].slice(0, MAX_ENTRIES);
    });
    const timer = setInterval(() => (now = Temporal.Now.instant()), TICK_MS);
    return () => {
      removeShockEventListener(id);
      clearInterval(timer);
    };
  });
</script>

<div class={cn('flex flex-col px-3 py-1', className)}>
  {#if failed}
    <PageError message={m.dashboards_logs_failed()} onRetry={() => load(filter)} class="py-4" />
  {:else if !entries}
    <div class="flex flex-col gap-2 py-2">
      {#each { length: 5 } as _, i (i)}<Skeleton class="h-8 w-full" />{/each}
    </div>
  {:else if entries.length === 0}
    <p class="text-muted-foreground py-6 text-center text-sm">{m.dashboards_logs_empty()}</p>
  {:else}
    <ul class="divide-y">
      {#each entries as entry (entry.id)}
        <li class="flex items-center gap-2 py-1.5 text-sm">
          <div class="min-w-0 flex-1">
            <p class="truncate">
              <span class="font-medium">{controlTypeLabel(entry.type)}</span>
              {#if entry.type !== 'Stop' && entry.type !== 0}
                <span class="tabular-nums">
                  {entry.intensity}% · {formatStatDuration(entry.duration)}
                </span>
              {/if}
            </p>
            <p class="text-muted-foreground truncate text-xs">{entry.shockerName} · {entry.by}</p>
          </div>
          <time
            class="text-muted-foreground shrink-0 text-xs"
            datetime={entry.at.toString()}
            title={entry.at.toLocaleString(intlLocale())}
          >
            {formatRelativeInstant(entry.at, now)}
          </time>
        </li>
      {/each}
    </ul>
    <a
      href={resolve(filter ? `shockers/logs?shockerId=${filter}` : 'shockers/logs')}
      class="text-muted-foreground hover:text-foreground py-2 text-center text-xs underline-offset-4 hover:underline"
    >
      {m.dashboards_logs_all()}
    </a>
  {/if}
</div>
