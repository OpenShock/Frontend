<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import {
    Check,
    CircleAlert,
    Ellipsis,
    LayoutDashboard,
    OctagonX,
    Pencil,
    Plus,
    Trash2,
    Type,
    X,
  } from '@lucide/svelte';
  import { beforeNavigate, goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { Container, EmptyState, PageError, PageHeader } from '@openshock/svelte-core/components';
  import { dialog } from '@openshock/svelte-core/components/dialog-manager';
  import { Button } from '@openshock/svelte-core/components/ui/button';
  import * as DropdownMenu from '@openshock/svelte-core/components/ui/dropdown-menu';
  import { cn } from '@openshock/svelte-core/utils';
  import { type CatalogShocker, buildCatalog, resolveSource } from '#lib/dashboards/catalog.js';
  import {
    type DashboardLayout,
    type Widget,
    appendWidget,
    cloneLayout,
    defaultWidgetSize,
    emptyLayout,
    layoutsEqual,
    removeWidget,
  } from '#lib/dashboards/layout.js';
  import { hasStarterContent, starterLayout } from '#lib/dashboards/starter.js';
  import { handleApiError } from '#lib/errorhandling/apiErrorHandling.js';
  import LoadedContent from '#lib/components/loading/LoadedContent.svelte';
  import ShockerGridSkeleton from '#lib/components/loading/ShockerGridSkeleton.svelte';
  import { registerBreadcrumbs } from '#lib/state/breadcrumbs-state.svelte.js';
  import {
    MAX_DASHBOARDS,
    createDashboard,
    dashboardsState,
    deleteDashboard,
    refreshDashboards,
    saveDashboard,
  } from '#lib/state/dashboards-state.svelte.js';
  import { ownHubs, ownHubsStatus, refreshOwnHubs } from '#lib/state/hubs-state.svelte.js';
  import {
    liveConnections,
    registerHubShockers,
    stopShockerLiveControl,
  } from '#lib/state/live-control-state.svelte.js';
  import { refreshSharedHubs, sharedHubsState } from '#lib/state/shared-hubs-state.svelte.js';
  import { announceStopAll } from '#lib/state/stop-all-state.svelte.js';
  import { sendStop } from '#lib/signalr/send-control.js';
  import { onMount } from 'svelte';
  import { toast } from 'svelte-sonner';
  import DashboardGrid from './dashboard-grid.svelte';
  import DialogDashboardName, { type DashboardNameResult } from './dialog-dashboard-name.svelte';
  import DialogWidgetConfig, { type WidgetConfig } from './dialog-widget-config.svelte';

  registerBreadcrumbs(() => [{ label: m.dashboards_title() }]);

  let loading = $state(true);

  async function load() {
    loading = true;
    const results = await Promise.allSettled([
      refreshDashboards(),
      refreshOwnHubs(),
      refreshSharedHubs(),
    ]);
    // Hub/share stores report their own errors; only the dashboard list is ours to surface.
    if (results[0].status === 'rejected') await handleApiError(results[0].reason);
    loading = false;
  }
  onMount(load);

  // Without these lists, blocks can't tell "deleted" from "didn't load", and saving a block's
  // configuration would drop the shockers that are merely unknown. So editing waits for them.
  const incomplete = $derived(!loading && (!ownHubsStatus.loaded || !sharedHubsState.loaded));
  let retrying = $state(false);

  async function retryHubs() {
    retrying = true;
    await Promise.allSettled([
      ownHubsStatus.loaded ? undefined : refreshOwnHubs(),
      sharedHubsState.loaded ? undefined : refreshSharedHubs(),
    ]);
    retrying = false;
  }

  const catalog = $derived(buildCatalog(ownHubs, sharedHubsState.value));

  // Make every controllable hub available to live control, like the shocker pages do.
  $effect(() => {
    // eslint-disable-next-line svelte/prefer-svelte-reactivity -- scratch set, never read reactively
    const hubIds = new Set<string>();
    for (const [hubId, hub] of ownHubs) {
      hubIds.add(hubId);
      registerHubShockers(
        hubId,
        hub.shockers.map((s) => ({ id: s.id, isPaused: s.isPaused }))
      );
    }
    for (const owner of sharedHubsState.value) {
      for (const device of owner.devices) {
        if (hubIds.has(device.id)) continue;
        hubIds.add(device.id);
        registerHubShockers(
          device.id,
          device.shockers
            .filter((s) => s.permissions.live)
            .map((s) => ({ id: s.id, isPaused: s.isPaused }))
        );
      }
    }
    for (const [hubId, conn] of liveConnections) {
      if (!hubIds.has(hubId)) {
        conn.disconnect();
        liveConnections.delete(hubId);
      }
    }
  });

  const dashboards = $derived(dashboardsState.list);
  const selectedId = $derived(page.url.searchParams.get('d'));
  const current = $derived(dashboards.find((d) => d.id === selectedId) ?? dashboards[0] ?? null);
  const atLimit = $derived(dashboards.length >= MAX_DASHBOARDS);

  let editing = $state(false);
  let draft = $state<DashboardLayout | null>(null);
  let saving = $state(false);
  let narrow = $state(false);

  const layout = $derived(editing && draft ? draft : (current?.layout ?? emptyLayout()));
  const dirty = $derived(editing && !!draft && !!current && !layoutsEqual(draft, current.layout));

  /** Every shocker the current dashboard controls, once each. */
  const dashboardShockers = $derived([
    ...new Map(
      layout.widgets
        .flatMap((w): CatalogShocker[] => resolveSource(w.source, catalog).shockers)
        .map((s) => [s.id, s])
    ).values(),
  ]);

  function stopAll() {
    for (const s of dashboardShockers) stopShockerLiveControl(s.hubId, s.id);
    // Known-paused shockers would only be refused, but that may be out of date; try them last.
    const ids = [...dashboardShockers]
      .sort((a, b) => Number(a.isPaused) - Number(b.isPaused))
      .map((s) => s.id);
    if (!sendStop(ids)) return;
    announceStopAll();
    toast.success(m.dashboards_stop_all_sent());
  }

  function select(id: string) {
    if (editing) return;
    goto(resolve(`dashboards?d=${id}`), { replace: true, reset: false });
  }

  function startEditing() {
    if (!current) return;
    draft = cloneLayout(current.layout);
    editing = true;
  }

  function stopEditing() {
    editing = false;
    draft = null;
  }

  async function cancelEditing() {
    if (dirty) {
      const result = await dialog.confirm({
        title: m.dashboards_discard_title(),
        desc: m.dashboards_discard_desc(),
        confirmButtonText: m.dashboards_discard_confirm(),
        cancelButtonText: m.dashboards_discard_keep(),
      });
      if (!result.confirmed) return;
    }
    stopEditing();
  }

  async function save() {
    if (!current || !draft) return;
    saving = true;
    try {
      await saveDashboard(current.id, current.name, draft);
      stopEditing();
      toast.success(m.dashboards_toast_saved());
    } catch (error) {
      await handleApiError(error);
    } finally {
      saving = false;
    }
  }

  beforeNavigate(({ cancel, type }) => {
    // Switching dashboards only rewrites the query string, which never happens while editing.
    if (dirty && type !== 'leave' && !confirm(m.dashboards_unsaved_changes())) cancel();
  });

  function onBeforeUnload(event: BeforeUnloadEvent) {
    if (dirty) event.preventDefault();
  }

  // ---- Dashboards --------------------------------------------------------------------------

  function askName(title: string, confirmText: string, initialName: string, offerStarter = false) {
    return dialog.createDialog<DashboardNameResult | undefined>((resolve) => ({
      content: DialogDashboardName,
      props: {
        title,
        confirmText,
        initialName,
        offerStarter,
        resolve,
        close: () => resolve(undefined),
      },
      resolve,
    }));
  }

  async function create() {
    if (atLimit) {
      toast.error(m.dashboards_limit_reached({ max: MAX_DASHBOARDS }));
      return;
    }
    const result = await askName(
      m.dashboards_name_dialog_create_title(),
      m.common_create(),
      dashboards.length === 0 ? m.dashboards_default_name() : '',
      hasStarterContent(catalog)
    );
    if (!result) return;
    try {
      const created = await createDashboard(
        result.name,
        result.starter ? starterLayout(catalog) : emptyLayout()
      );
      toast.success(m.dashboards_toast_created());
      await goto(resolve(`dashboards?d=${created.id}`), { replace: true, reset: false });
      // A starter dashboard is ready to use; an empty one needs blocks first.
      if (!result.starter && !incomplete) startEditing();
    } catch (error) {
      await handleApiError(error);
    }
  }

  async function rename() {
    if (!current) return;
    const result = await askName(
      m.dashboards_name_dialog_rename_title(),
      m.common_save(),
      current.name
    );
    if (!result || result.name === current.name) return;
    const { name } = result;
    try {
      // Only the name changes; an in-progress layout draft stays a draft.
      await saveDashboard(current.id, name, current.layout);
    } catch (error) {
      await handleApiError(error);
    }
  }

  async function remove() {
    if (!current) return;
    const target = current;
    const result = await dialog.confirm({
      title: m.dashboards_delete_confirm_title({ name: target.name }),
      desc: m.dashboards_delete_confirm_desc(),
      confirmButtonText: m.common_delete(),
    });
    if (!result.confirmed) return;
    try {
      await deleteDashboard(target.id);
      stopEditing();
      toast.success(m.dashboards_toast_deleted());
      await goto(resolve('dashboards'), { replace: true, reset: false });
    } catch (error) {
      await handleApiError(error);
    }
  }

  // ---- Blocks ------------------------------------------------------------------------------

  function configureDialog(initial?: WidgetConfig) {
    return dialog.createDialog<WidgetConfig | undefined>((resolve) => ({
      content: DialogWidgetConfig,
      props: { catalog, initial, resolve, close: () => resolve(undefined) },
      resolve,
    }));
  }

  async function addBlock() {
    if (!current) return;
    const config = await configureDialog();
    if (!config) return;
    if (!editing) startEditing();
    if (!draft) return;
    draft = appendWidget(draft, {
      id: crypto.randomUUID(),
      ...config,
      ...defaultWidgetSize(config.source, config.mode),
    });
  }

  async function configureBlock(id: string) {
    const widget = draft?.widgets.find((w) => w.id === id);
    if (!widget) return;
    const config = await configureDialog({
      title: widget.title,
      source: widget.source,
      mode: widget.mode,
    });
    if (!config || !draft) return;
    draft = {
      ...draft,
      widgets: draft.widgets.map((w) => (w.id === id ? { ...w, ...config } : w)),
    };
  }

  function removeBlock(id: string) {
    if (draft) draft = removeWidget(draft, id);
  }

  function onGridChange(widgets: Widget[]) {
    if (draft) draft = { ...draft, widgets };
  }
</script>

<svelte:window onbeforeunload={onBeforeUnload} />

<Container>
  <PageHeader title={m.dashboards_title()} subtitle={m.dashboards_subtitle()}>
    {#if !loading && current}
      <div class="flex flex-wrap items-center gap-1">
        {#if editing}
          <Button variant="secondary" size="sm" onclick={addBlock}>
            <Plus class="size-4" />
            {m.dashboards_add_block()}
          </Button>
          <Button variant="ghost" size="sm" onclick={cancelEditing} disabled={saving}>
            <X class="size-4" />
            {m.common_cancel()}
          </Button>
          <Button size="sm" onclick={save} disabled={saving || !dirty}>
            <Check class="size-4" />
            {saving ? m.common_saving() : m.common_save()}
          </Button>
        {:else}
          <Button variant="secondary" size="sm" onclick={startEditing} disabled={incomplete}>
            <Pencil class="size-4" />
            {m.dashboards_edit_layout()}
          </Button>
        {/if}
        <DropdownMenu.Root>
          <DropdownMenu.Trigger>
            {#snippet child({ props })}
              <Button {...props} variant="ghost" size="sm" aria-label={m.dashboards_more_actions()}>
                <Ellipsis class="size-4" />
              </Button>
            {/snippet}
          </DropdownMenu.Trigger>
          <DropdownMenu.Content align="end">
            <DropdownMenu.Item class="cursor-pointer" onclick={rename}>
              <Type class="size-4" />
              {m.dashboards_rename()}
            </DropdownMenu.Item>
            <DropdownMenu.Separator />
            <DropdownMenu.Item class="text-destructive cursor-pointer" onclick={remove}>
              <Trash2 class="size-4" />
              {m.dashboards_delete()}
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Root>
      </div>
    {/if}
  </PageHeader>

  {#if loading}
    <ShockerGridSkeleton />
  {:else if !dashboardsState.loaded}
    <PageError message={m.dashboards_load_failed()} onRetry={load} />
  {:else}
    <LoadedContent>
      {#if !current}
        <EmptyState
          icon={LayoutDashboard}
          title={m.dashboards_empty_title()}
          description={m.dashboards_empty_desc()}
        >
          <Button size="lg" onclick={create}>
            <Plus class="size-4" />
            {m.dashboards_create_first()}
          </Button>
        </EmptyState>
      {:else}
        <!-- Dashboard tabs -->
        <div class="flex w-full items-center gap-1 overflow-x-auto pb-1" role="tablist">
          {#each dashboards as dashboard (dashboard.id)}
            {@const active = dashboard.id === current.id}
            <Button
              role="tab"
              aria-selected={active}
              variant={active ? 'secondary' : 'ghost'}
              size="sm"
              class={cn('shrink-0', !active && 'text-muted-foreground')}
              disabled={editing && !active}
              onclick={() => select(dashboard.id)}
            >
              {dashboard.name}
            </Button>
          {/each}
          <Button
            variant="ghost"
            size="sm"
            class="shrink-0"
            aria-label={m.dashboards_create()}
            title={atLimit
              ? m.dashboards_limit_reached({ max: MAX_DASHBOARDS })
              : m.dashboards_create()}
            disabled={editing || atLimit}
            onclick={create}
          >
            <Plus class="size-4" />
          </Button>
        </div>

        {#if incomplete}
          <div
            class="border-destructive/40 bg-destructive/10 flex w-full flex-wrap items-center gap-2 rounded-md border px-3 py-2 text-sm"
            role="alert"
          >
            <CircleAlert class="text-destructive size-4 shrink-0" />
            <span class="min-w-0 flex-1">{m.dashboards_incomplete()}</span>
            <Button variant="outline" size="sm" onclick={retryHubs} disabled={retrying}>
              {m.common_retry()}
            </Button>
          </div>
        {/if}

        {#if editing}
          <p class="text-muted-foreground bg-muted/50 w-full rounded-md px-3 py-2 text-sm">
            {narrow ? m.dashboards_editing_hint_mobile() : m.dashboards_editing_hint()}
          </p>
        {/if}

        {#if layout.widgets.length === 0}
          <EmptyState
            icon={LayoutDashboard}
            title={m.dashboards_empty_layout_title()}
            description={m.dashboards_empty_layout_desc()}
          >
            <Button size="lg" onclick={addBlock} disabled={incomplete}>
              <Plus class="size-4" />
              {m.dashboards_add_block()}
            </Button>
          </EmptyState>
        {:else}
          <DashboardGrid
            widgets={layout.widgets}
            {catalog}
            {editing}
            {incomplete}
            bind:narrow
            onchange={onGridChange}
            onConfigure={configureBlock}
            onRemove={removeBlock}
          />
          {#if !editing && dashboardShockers.length > 0}
            <!-- Stays in view however long the dashboard is. -->
            <div class="pointer-events-none sticky bottom-4 z-40 flex justify-center">
              <Button
                size="lg"
                class="bg-destructive hover:bg-destructive/90 pointer-events-auto h-11 px-5 text-white shadow-lg"
                title={m.dashboards_stop_all_desc()}
                onclick={stopAll}
              >
                <OctagonX class="size-5" />
                {m.dashboards_stop_all()}
              </Button>
            </div>
          {/if}
        {/if}
      {/if}
    </LoadedContent>
  {/if}
</Container>
