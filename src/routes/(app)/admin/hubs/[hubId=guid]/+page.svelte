<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import {
    type AdminHubDto,
    adminDeleteHub,
    adminGetHubById,
    adminRenameHub,
    adminRotateHubToken,
  } from '#lib/api/index.js';
  import Cpu from '@lucide/svelte/icons/cpu';
  import KeyRound from '@lucide/svelte/icons/key-round';
  import Pencil from '@lucide/svelte/icons/pencil';
  import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import Zap from '@lucide/svelte/icons/zap';
  import { Container, EmptyState, PageHeader } from '@openshock/svelte-core/components';
  import { dialog } from '@openshock/svelte-core/components/dialog-manager';
  import { Badge } from '@openshock/svelte-core/components/ui/badge';
  import { Button } from '@openshock/svelte-core/components/ui/button';
  import * as Card from '@openshock/svelte-core/components/ui/card';
  import { createNowTicker } from '@openshock/svelte-core/utils';
  import { handleApiError } from '#lib/errorhandling/apiErrorHandling.js';
  import { intlLocale } from '#lib/i18n/intl.js';
  import CardsSkeleton from '#lib/components/loading/CardsSkeleton.svelte';
  import LoadedContent from '#lib/components/loading/LoadedContent.svelte';
  import { registerBreadcrumbs } from '#lib/state/breadcrumbs-state.svelte.js';
  import { formatRelativeInstant } from '#lib/utils/datetime.js';
  import { toast } from 'svelte-sonner';
  import RenameDialog from '../../dialog-rename.svelte';

  let hub = $state<AdminHubDto | null>(null);
  let hasLoaded = $state(false);
  let isFetching = $state(false);

  // Bumped to force a re-fetch after a mutation.
  let refreshNonce = $state(0);

  // Which hub `hub` holds. Deliberately not `$state`, see the user page.
  let displayedHubId: string | undefined = undefined;

  let renameOpen = $state(false);

  const clock = createNowTicker();

  registerBreadcrumbs(() => [
    { label: m.sidebar_hubs() },
    { label: hub?.name ?? (hasLoaded ? m.admin_not_found() : m.common_loading()) },
  ]);

  $effect(() => {
    void refreshNonce; // re-run after a mutation
    const hubId = page.params.hubId;

    if (displayedHubId !== hubId) {
      // The controls act on whatever `hub` holds, so the previous hub must not stay on screen.
      displayedHubId = hubId;
      hub = null;
      hasLoaded = false;
    }

    if (!hubId) {
      hasLoaded = true;
      return;
    }

    // A superseded request must not write to the page.
    let cancelled = false;
    const controller = new AbortController();

    isFetching = true;
    adminGetHubById({ path: { hubId }, signal: controller.signal })
      .then((response) => {
        if (cancelled) return;
        hub = response;
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        // A missing hub is the page's own empty state, not an error toast.
        return handleApiError(error, {
          fallback: (problem) => {
            if (problem.status !== 404) return false;
            hub = null;
          },
        });
      })
      .finally(() => {
        if (cancelled) return;
        isFetching = false;
        hasLoaded = true;
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  });

  const refresh = () => refreshNonce++;

  const when = (instant: Temporal.Instant) =>
    `${instant.toLocaleString(intlLocale())} (${formatRelativeInstant(instant, clock.current)})`;

  let details = $derived.by(() => {
    if (!hub) return [];
    return [
      { label: m.admin_hub_id(), value: hub.id, mono: true },
      { label: m.common_created(), value: when(hub.createdAt) },
    ];
  });

  let connection = $derived.by(() => {
    const online = hub?.online;
    if (!online) return [];
    const unknown = m.common_unknown();
    return [
      { label: m.admin_hub_gateway(), value: online.gateway },
      { label: m.admin_hub_firmware(), value: online.firmwareVersion },
      { label: m.admin_hub_connected(), value: when(online.connectedAt) },
      { label: m.admin_hub_booted(), value: when(online.bootedAt) },
      { label: m.admin_hub_ip_address(), value: online.ip ?? unknown, mono: true },
      { label: m.admin_hub_country(), value: online.country ?? unknown },
      {
        label: m.admin_hub_network(),
        value: online.asnOrg
          ? `${online.asnOrg}${online.asn === null ? '' : ` (AS${online.asn})`}`
          : unknown,
      },
      {
        label: m.admin_hub_latency(),
        value: online.latencyMs === null ? unknown : `${online.latencyMs} ms`,
      },
      {
        label: m.admin_hub_wifi_signal(),
        value: online.rssi === null ? unknown : `${online.rssi} dBm`,
      },
      { label: m.admin_hub_user_agent(), value: online.userAgent ?? unknown },
    ];
  });

  async function rotateToken() {
    if (!hub) return;
    const result = await dialog.confirm({
      title: m.admin_hub_rotate_title({ name: hub.name }),
      desc: m.admin_hub_rotate_desc(),
      confirmButtonText: m.admin_hub_rotate_token(),
    });
    if (!result.confirmed) return;
    try {
      await adminRotateHubToken({ path: { hubId: hub.id } });
      toast.success(m.admin_hub_rotated());
      refresh();
    } catch (error) {
      await handleApiError(error);
    }
  }

  async function deleteHub() {
    if (!hub) return;
    const ownerId = hub.owner.id;
    const result = await dialog.confirm({
      title: m.admin_delete_title({ name: hub.name }),
      desc: m.admin_hub_delete_desc({ count: hub.shockers.length }),
      confirmButtonText: m.admin_hub_delete_confirm(),
    });
    if (!result.confirmed) return;
    try {
      await adminDeleteHub({ path: { hubId: hub.id } });
      toast.success(m.admin_hub_deleted());
      await goto(resolve(`admin/users/${ownerId}`));
    } catch (error) {
      await handleApiError(error);
    }
  }
</script>

{#if hub}
  {@const current = hub}
  <RenameDialog
    bind:open={renameOpen}
    title={m.admin_hub_rename_title()}
    renamedMessage={m.admin_hub_renamed()}
    currentName={current.name}
    rename={(name) => adminRenameHub({ path: { hubId: current.id }, body: { name } })}
    onChanged={refresh}
  />
{/if}

<Container>
  {#if !hasLoaded}
    <CardsSkeleton header label={m.admin_hub_loading()} />
  {:else}
    <LoadedContent>
      {#if !hub}
        <EmptyState
          icon={Cpu}
          title={m.admin_hub_not_found_title()}
          description={m.admin_hub_not_found_desc()}
        >
          <Button variant="outline" href={resolve('admin/lookup')}>{m.admin_lookup_an_id()}</Button>
        </EmptyState>
      {:else}
        <PageHeader title={hub.name} subtitle={m.admin_hub_subtitle({ name: hub.owner.name })}>
          <Button variant="outline" onclick={() => (renameOpen = true)}>
            <Pencil />
            {m.admin_rename()}
          </Button>
          <Button variant="outline" onclick={rotateToken}>
            <KeyRound />
            {m.admin_hub_rotate_token()}
          </Button>
          <Button variant="destructive" onclick={deleteHub}>
            <Trash2 />
            {m.common_delete()}
          </Button>
          <Button variant="outline" onclick={refresh} disabled={isFetching}>
            <RotateCcw class={isFetching ? 'animate-spin' : ''} />
            {m.common_refresh()}
          </Button>
        </PageHeader>

        <div class="flex w-full min-w-0 flex-col gap-6">
          <div class="flex flex-wrap items-center gap-2">
            <Badge variant={hub.online ? 'default' : 'secondary'}>
              {hub.online ? m.common_online() : m.common_offline()}
            </Badge>
          </div>

          <Card.Root>
            <Card.Header>
              <Card.Title>{m.admin_hub()}</Card.Title>
            </Card.Header>
            <Card.Content>
              <dl class="grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2">
                {#each details as detail (detail.label)}
                  <div class="flex min-w-0 flex-col">
                    <dt class="text-muted-foreground text-xs">{detail.label}</dt>
                    <dd
                      class="truncate text-sm {detail.mono ? 'font-mono' : ''}"
                      title={detail.value}
                    >
                      {detail.value}
                    </dd>
                  </div>
                {/each}
                <div class="flex min-w-0 flex-col">
                  <dt class="text-muted-foreground text-xs">{m.common_owner()}</dt>
                  <dd class="truncate text-sm">
                    <a class="underline" href={resolve(`admin/users/${hub.owner.id}`)}>
                      {hub.owner.name}
                    </a>
                    <span class="text-muted-foreground">({hub.owner.email})</span>
                  </dd>
                </div>
              </dl>
            </Card.Content>
          </Card.Root>

          {#if hub.online}
            <Card.Root>
              <Card.Header>
                <Card.Title>{m.admin_hub_connection()}</Card.Title>
              </Card.Header>
              <Card.Content>
                <dl class="grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2">
                  {#each connection as detail (detail.label)}
                    <div class="flex min-w-0 flex-col">
                      <dt class="text-muted-foreground text-xs">{detail.label}</dt>
                      <dd
                        class="truncate text-sm {detail.mono ? 'font-mono' : ''}"
                        title={detail.value}
                      >
                        {detail.value}
                      </dd>
                    </div>
                  {/each}
                </dl>
              </Card.Content>
            </Card.Root>
          {/if}

          <Card.Root>
            <Card.Header>
              <Card.Title>{m.admin_hub_shockers_count({ count: hub.shockers.length })}</Card.Title>
            </Card.Header>
            <Card.Content>
              {#if hub.shockers.length === 0}
                <EmptyState compact icon={Zap} title={m.admin_hub_no_shockers()} />
              {:else}
                <ul class="divide-y rounded-md border">
                  {#each hub.shockers as shocker (shocker.id)}
                    <li class="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2">
                      <Zap class="text-muted-foreground size-3.5 shrink-0" />
                      <a
                        class="min-w-0 flex-1 truncate text-sm underline"
                        href={resolve(`admin/shockers/${shocker.id}`)}
                      >
                        {shocker.name}
                      </a>
                      {#if shocker.isPaused}
                        <Badge variant="outline">{m.common_paused()}</Badge>
                      {/if}
                      <span class="text-muted-foreground text-xs">{shocker.model}</span>
                      <span class="text-muted-foreground font-mono text-xs">{shocker.id}</span>
                    </li>
                  {/each}
                </ul>
              {/if}
            </Card.Content>
          </Card.Root>
        </div>
      {/if}
    </LoadedContent>
  {/if}
</Container>
