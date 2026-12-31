<script lang="ts">
  import { shockerGetAllShockerLogs } from '#lib/api/index.js';
  import { controlTypeLabel } from '#lib/i18n/control-type.js';
  import { intlLocale } from '#lib/i18n/intl.js';
  import { m } from '#lib/paraglide/messages.js';
  import { addLiveControlListener } from '#lib/signalr/handlers/LiveControlActive.js';
  import { addShockEventListener, removeShockEventListener } from '#lib/signalr/handlers/Log.js';
  import { getConnectionState } from '#lib/signalr/user.svelte.js';
  import {
    ControlActivity,
    type ControlActivityEntry,
  } from '#lib/state/control-activity.svelte.js';
  import { formatStatDuration } from '#lib/utils/controlStats.js';
  import { formatRelativeInstant } from '#lib/utils/datetime.js';
  import { PageError } from '@openshock/svelte-core/components';
  import * as Avatar from '@openshock/svelte-core/components/ui/avatar';
  import { Skeleton } from '@openshock/svelte-core/components/ui/skeleton';
  import { HubConnectionState } from '@microsoft/signalr';
  import { onMount, untrack, type Snippet } from 'svelte';

  interface Props {
    /** Only these shockers of the user. Fixed for as long as the component exists. */
    shockerIds?: string[];
    /** Frames the content; `running` tells whether it shows current activity or the last shock. */
    children: Snippet<[running: boolean, content: Snippet]>;
  }

  let { shockerIds, children }: Props = $props();

  const isShown = (shockerId: string) => !shockerIds || shockerIds.includes(shockerId);

  // The logs can't be filtered by type, so look back far enough to find a shock among the rest.
  const LOOKBACK = 100;
  const TICK_MS = 15_000;

  const activity = new ControlActivity();
  let status = $state<'loading' | 'ready' | 'failed'>('loading');
  let now = $state.raw(Temporal.Now.instant());

  const running = $derived(activity.active.length > 0);

  let loading: AbortController | undefined;

  async function load() {
    loading?.abort();
    loading = new AbortController();
    const { signal } = loading;
    status = 'loading';
    try {
      const { items } = await shockerGetAllShockerLogs({
        query: { page: 1, pageSize: LOOKBACK, shockerIds },
        signal,
      });
      // Aborting after the response was read no longer rejects the request.
      if (signal.aborted) return;
      now = Temporal.Now.instant();
      activity.seed(items);
      status = 'ready';
    } catch (error) {
      if (signal.aborted) return;
      console.error('Failed to load the last shock', error);
      status = 'failed';
    }
  }

  // Nothing is delivered while disconnected, so catch up once the connection is back.
  let wasConnected = getConnectionState() === HubConnectionState.Connected;
  $effect(() => {
    const connected = getConnectionState() === HubConnectionState.Connected;
    if (connected && !wasConnected) untrack(() => void load());
    wasConnected = connected;
  });

  onMount(() => {
    const id = crypto.randomUUID();
    addShockEventListener(id, null, (sender, log) => {
      if (!isShown(log.shocker.id)) return;
      now = Temporal.Now.instant();
      activity.handle(sender, log);
    });
    const removeLiveListener = addLiveControlListener((sender, shockers) =>
      activity.handleLive(
        sender,
        shockers.filter((s) => isShown(s.shocker.id))
      )
    );
    const timer = setInterval(() => (now = Temporal.Now.instant()), TICK_MS);
    void load();
    return () => {
      removeShockEventListener(id);
      removeLiveListener();
      clearInterval(timer);
      loading?.abort();
      activity.destroy();
    };
  });
</script>

{#snippet row(entry: ControlActivityEntry, showTime: boolean)}
  <div class="flex items-center gap-3">
    <Avatar.Root class="size-10 shrink-0">
      <Avatar.Image src={entry.by.image} alt="" />
      <Avatar.Fallback>{entry.by.name.charAt(0)}</Avatar.Fallback>
    </Avatar.Root>
    <div class="min-w-0 flex-1">
      <p class="truncate font-medium">{entry.by.name}</p>
      <p class="text-muted-foreground truncate text-xs">
        {entry.shockerName}
        {#if showTime}
          · <time datetime={entry.at.toString()} title={entry.at.toLocaleString(intlLocale())}>
            {formatRelativeInstant(entry.at, now)}
          </time>
        {/if}
      </p>
    </div>
    <div class="shrink-0 text-right">
      <p class="text-2xl font-bold tabular-nums">{entry.intensity}%</p>
      <p class="text-muted-foreground text-xs">
        {controlTypeLabel(entry.type)} · {entry.duration === null
          ? m.common_live()
          : formatStatDuration(entry.duration)}
      </p>
    </div>
  </div>
{/snippet}

{#snippet content()}
  {#if running}
    {#each activity.active as entry (entry.shockerId)}
      {@render row(entry, false)}
    {/each}
  {:else if activity.lastShock}
    {@render row(activity.lastShock, true)}
  {:else if status === 'loading'}
    <Skeleton class="h-12 w-full" />
  {:else if status === 'failed'}
    <PageError message={m.home_control_failed()} onRetry={load} class="py-2" />
  {:else}
    <p class="text-muted-foreground text-sm">{m.home_control_none()}</p>
  {/if}
{/snippet}

{@render children(running, content)}
