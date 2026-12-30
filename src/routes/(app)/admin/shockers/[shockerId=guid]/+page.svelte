<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import {
    type AdminShockerDto,
    adminDeleteShocker,
    adminGetShockerById,
    adminRenameShocker,
  } from '#lib/api/index.js';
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

  let shocker = $state<AdminShockerDto | null>(null);
  let hasLoaded = $state(false);
  let isFetching = $state(false);

  // Bumped to force a re-fetch after a mutation.
  let refreshNonce = $state(0);

  // Which shocker `shocker` holds. Deliberately not `$state`, see the user page.
  let displayedShockerId: string | undefined = undefined;

  let renameOpen = $state(false);

  const clock = createNowTicker();

  registerBreadcrumbs(() => [
    { label: m.sidebar_shockers() },
    { label: shocker?.name ?? (hasLoaded ? m.admin_not_found() : m.common_loading()) },
  ]);

  $effect(() => {
    void refreshNonce; // re-run after a mutation
    const shockerId = page.params.shockerId;

    if (displayedShockerId !== shockerId) {
      // The controls act on whatever `shocker` holds, so the previous one must not stay on screen.
      displayedShockerId = shockerId;
      shocker = null;
      hasLoaded = false;
    }

    if (!shockerId) {
      hasLoaded = true;
      return;
    }

    // A superseded request must not write to the page.
    let cancelled = false;
    const controller = new AbortController();

    isFetching = true;
    adminGetShockerById({ path: { shockerId }, signal: controller.signal })
      .then((response) => {
        if (cancelled) return;
        shocker = response;
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        // A missing shocker is the page's own empty state, not an error toast.
        return handleApiError(error, {
          fallback: (problem) => {
            if (problem.status !== 404) return false;
            shocker = null;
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

  let details = $derived.by(() => {
    if (!shocker) return [];
    return [
      { label: m.admin_shocker_id(), value: shocker.id, mono: true },
      { label: m.admin_shocker_model(), value: shocker.model },
      { label: m.admin_shocker_rf_id(), value: shocker.rfId.toString(), mono: true },
      {
        label: m.common_created(),
        value: `${shocker.createdAt.toLocaleString(intlLocale())} (${formatRelativeInstant(shocker.createdAt, clock.current)})`,
      },
    ];
  });

  async function deleteShocker() {
    if (!shocker) return;
    const hubId = shocker.hub.id;
    const result = await dialog.confirm({
      title: m.admin_delete_title({ name: shocker.name }),
      desc: m.admin_shocker_delete_desc(),
      confirmButtonText: m.admin_shocker_delete_confirm(),
    });
    if (!result.confirmed) return;
    try {
      await adminDeleteShocker({ path: { shockerId: shocker.id } });
      toast.success(m.admin_shocker_deleted());
      await goto(resolve(`admin/hubs/${hubId}`));
    } catch (error) {
      await handleApiError(error);
    }
  }
</script>

{#if shocker}
  {@const current = shocker}
  <RenameDialog
    bind:open={renameOpen}
    title={m.admin_shocker_rename_title()}
    renamedMessage={m.admin_shocker_renamed()}
    currentName={current.name}
    rename={(name) => adminRenameShocker({ path: { shockerId: current.id }, body: { name } })}
    onChanged={refresh}
  />
{/if}

<Container>
  {#if !hasLoaded}
    <CardsSkeleton header label={m.admin_shocker_loading()} />
  {:else}
    <LoadedContent>
      {#if !shocker}
        <EmptyState
          icon={Zap}
          title={m.admin_shocker_not_found_title()}
          description={m.admin_shocker_not_found_desc()}
        >
          <Button variant="outline" href={resolve('admin/lookup')}>{m.admin_lookup_an_id()}</Button>
        </EmptyState>
      {:else}
        <PageHeader
          title={shocker.name}
          subtitle={m.admin_shocker_subtitle({ name: shocker.owner.name })}
        >
          <Button variant="outline" onclick={() => (renameOpen = true)}>
            <Pencil />
            {m.admin_rename()}
          </Button>
          <Button variant="destructive" onclick={deleteShocker}>
            <Trash2 />
            {m.common_delete()}
          </Button>
          <Button variant="outline" onclick={refresh} disabled={isFetching}>
            <RotateCcw class={isFetching ? 'animate-spin' : ''} />
            {m.common_refresh()}
          </Button>
        </PageHeader>

        <div class="flex w-full min-w-0 flex-col gap-6">
          {#if shocker.isPaused}
            <div class="flex flex-wrap items-center gap-2">
              <Badge variant="outline">{m.common_paused()}</Badge>
            </div>
          {/if}

          <Card.Root>
            <Card.Header>
              <Card.Title>{m.admin_shocker()}</Card.Title>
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
                  <dt class="text-muted-foreground text-xs">{m.admin_hub()}</dt>
                  <dd class="truncate text-sm">
                    <a class="underline" href={resolve(`admin/hubs/${shocker.hub.id}`)}>
                      {shocker.hub.name}
                    </a>
                  </dd>
                </div>
                <div class="flex min-w-0 flex-col">
                  <dt class="text-muted-foreground text-xs">{m.common_owner()}</dt>
                  <dd class="truncate text-sm">
                    <a class="underline" href={resolve(`admin/users/${shocker.owner.id}`)}>
                      {shocker.owner.name}
                    </a>
                    <span class="text-muted-foreground">({shocker.owner.email})</span>
                  </dd>
                </div>
              </dl>
            </Card.Content>
          </Card.Root>
        </div>
      {/if}
    </LoadedContent>
  {/if}
</Container>
