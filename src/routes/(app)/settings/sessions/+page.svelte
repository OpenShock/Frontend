<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import { sessionsListSessions } from '#lib/api/index.js';
  import type { LoginSessionResponse } from '#lib/api/index.js';
  import MonitorSmartphone from '@lucide/svelte/icons/monitor-smartphone';
  import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
  import { Container, EmptyState, PageError, PageHeader } from '@openshock/svelte-core/components';
  import { Button } from '@openshock/svelte-core/components/ui/button';
  import * as Card from '@openshock/svelte-core/components/ui/card';
  import { handleApiError } from '#lib/errorhandling/apiErrorHandling.js';
  import { onMount } from 'svelte';
  import { toast } from 'svelte-sonner';
  import ListSkeleton from '#lib/components/loading/ListSkeleton.svelte';
  import LoadedContent from '#lib/components/loading/LoadedContent.svelte';
  import { registerBreadcrumbs } from '#lib/state/breadcrumbs-state.svelte.js';
  import { getReadableUserAgentName } from '#lib/utils/index.js';
  import { formatRelativeInstant, formatRelativeInstantOrNull } from '#lib/utils/datetime.js';
  import { createNowTicker } from '@openshock/svelte-core/utils';
  import SessionActions from './session-actions.svelte';

  registerBreadcrumbs(() => [
    { label: m.sidebar_group_settings(), href: 'settings/account' },
    { label: m.sidebar_settings_sessions() },
  ]);

  let data = $state<LoginSessionResponse[]>([]);
  // Distinguished from "loaded and empty" so the empty state can't stand in for
  // a request that is still running or has failed.
  let loading = $state(true);
  let failed = $state(false);

  const clock = createNowTicker();

  function onRevoked(sessionId: string) {
    const idx = data.findIndex((session) => session.id === sessionId);
    if (idx === -1) return;

    data.splice(idx, 1);
  }

  function deviceName(userAgent: string | null): string {
    if (!userAgent) return m.sessions_unknown_device();
    return getReadableUserAgentName(userAgent) ?? userAgent;
  }

  async function fetchSessions(): Promise<boolean> {
    loading = true;
    try {
      data = await sessionsListSessions();
      failed = false;
      return true;
    } catch (error) {
      failed = true;
      await handleApiError(error);
      return false;
    } finally {
      loading = false;
    }
  }

  async function onRefreshClicked() {
    if (await fetchSessions()) {
      toast.success(m.sessions_toast_refreshed());
    }
  }

  onMount(fetchSessions);
</script>

<Container>
  <PageHeader title={m.sidebar_settings_sessions()} subtitle={m.sessions_subtitle()}>
    <Button variant="outline" onclick={onRefreshClicked} disabled={loading}>
      <RotateCcw />
      {m.common_refresh()}
    </Button>
  </PageHeader>
  <Card.Content class="w-full">
    {#if loading && data.length === 0}
      <ListSkeleton />
    {:else}
      <LoadedContent>
        {#if failed && data.length === 0}
          <PageError message={m.sessions_load_failed()} onRetry={fetchSessions} />
        {:else if data.length === 0}
          <EmptyState
            icon={MonitorSmartphone}
            title={m.sessions_empty_title()}
            description={m.sessions_empty_desc()}
          />
        {:else}
          <!-- Narrow lists put the details on their own line below the name and its actions. -->
          <div class="@container divide-y rounded-md border">
            {#each data as session (session.id)}
              {@const lastSeen = formatRelativeInstantOrNull(session.lastUsed, clock.current)}
              <div class="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
                <div class="flex min-w-0 flex-1 items-center gap-2">
                  <span class="truncate font-medium" title={session.userAgent ?? undefined}>
                    {deviceName(session.userAgent)}
                  </span>
                  <span class="text-muted-foreground shrink-0 text-sm">{session.ip}</span>
                </div>
                <div
                  class="text-muted-foreground order-last flex w-full flex-wrap items-center gap-x-4 text-sm @3xl:order-none @3xl:w-auto @3xl:shrink-0"
                >
                  <span>
                    {lastSeen ? m.sessions_last_seen({ time: lastSeen }) : m.common_never_used()}
                  </span>
                  <span>
                    {m.sessions_signed_in({
                      time: formatRelativeInstant(session.created, clock.current),
                    })}
                  </span>
                  <span>
                    {m.common_expires({
                      time: formatRelativeInstant(session.expires, clock.current),
                    })}
                  </span>
                </div>
                <SessionActions {session} {onRevoked} />
              </div>
            {/each}
          </div>
        {/if}
      </LoadedContent>
    {/if}
  </Card.Content>
</Container>
