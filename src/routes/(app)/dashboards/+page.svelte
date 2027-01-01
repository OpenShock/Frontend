<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import {
    Check,
    CircleAlert,
    Ellipsis,
    ArrowLeft,
    ArrowRight,
    Copy,
    Download,
    LayoutDashboard,
    Maximize,
    Minimize,
    OctagonX,
    Pencil,
    Plus,
    Redo2,
    Trash2,
    Type,
    Undo2,
    Upload,
    X,
  } from '@lucide/svelte';
  import { beforeNavigate, goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { Badge } from '@openshock/svelte-core/components/ui/badge';
  import * as UnderlineTabs from '@openshock/svelte-core/components/underline-tabs';
  import { Container, EmptyState, PageError, PageHeader } from '@openshock/svelte-core/components';
  import { dialog } from '@openshock/svelte-core/components/dialog-manager';
  import { Button } from '@openshock/svelte-core/components/ui/button';
  import * as DropdownMenu from '@openshock/svelte-core/components/ui/dropdown-menu';
  import * as Sheet from '@openshock/svelte-core/components/ui/sheet';
  import {
    type CatalogShocker,
    buildCatalog,
    defaultSource,
    resolveSource,
  } from '#lib/dashboards/catalog.js';
  import {
    type DashboardLayout,
    type Widget,
    type WidgetView,
    appendWidget,
    cloneLayout,
    defaultWidgetSize,
    duplicateWidget,
    emptyLayout,
    layoutsEqual,
    moveInNarrowOrder,
    narrowWidgets,
    placeWidget,
    removeWidget,
    withNewIds,
  } from '#lib/dashboards/layout.js';
  import { DashboardPrefs } from '#lib/dashboards/device-prefs.svelte.js';
  import { DraftHistory } from '#lib/dashboards/draft-history.svelte.js';
  import { defaultPreset } from '#lib/dashboards/presets.js';
  import { exportDashboard, exportFileName, importDashboard } from '#lib/dashboards/transfer.js';
  import { starterHub, starterLayout } from '#lib/dashboards/starter.js';
  import { handleApiError } from '#lib/errorhandling/apiErrorHandling.js';
  import LoadedContent from '#lib/components/loading/LoadedContent.svelte';
  import ShockerGridSkeleton from '#lib/components/loading/ShockerGridSkeleton.svelte';
  import { registerBreadcrumbs } from '#lib/state/breadcrumbs-state.svelte.js';
  import {
    DASHBOARD_NAME_MAX_LENGTH,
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
  import { onMount, tick } from 'svelte';
  import { toast } from 'svelte-sonner';
  import BlockPanel from './block-panel.svelte';
  import DashboardGrid from './dashboard-grid.svelte';
  import DialogDashboardName, { type DashboardNameResult } from './dialog-dashboard-name.svelte';
  import type { WidgetConfig } from './widget-config-form.svelte';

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

  const prefs = new DashboardPrefs();
  const dashboards = $derived(prefs.sort(dashboardsState.list));
  const selectedId = $derived(page.url.searchParams.get('d'));
  const current = $derived(
    dashboards.find((d) => d.id === selectedId) ??
      dashboards.find((d) => d.id === prefs.lastId) ??
      dashboards[0] ??
      null
  );
  const currentIndex = $derived(dashboards.findIndex((d) => d.id === current?.id));
  $effect(() => {
    if (current) prefs.lastId = current.id;
  });

  const atLimit = $derived(dashboards.length >= MAX_DASHBOARDS);

  let editing = $state(false);
  /** The dashboard the draft belongs to. */
  let editingId: string | null = null;
  let history = $state.raw<DraftHistory | null>(null);
  const draft = $derived(history?.current ?? null);
  let saving = $state(false);
  let narrow = $state(false);

  const layout = $derived(editing && draft ? draft : (current?.layout ?? emptyLayout()));
  const dirty = $derived(editing && !!draft && !!current && !layoutsEqual(draft, current.layout));

  /** Every shocker the current dashboard controls, once each. */
  const dashboardShockers = $derived([
    ...new Map(
      layout.widgets
        .filter((w) => w.view === 'control' || w.view === 'presets')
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
    history = new DraftHistory(cloneLayout(current.layout));
    editingId = current.id;
    editing = true;
    // The fullscreen view covers the editor's controls.
    if (fullscreen) void setFullscreen(false);
  }

  function stopEditing() {
    editing = false;
    history = null;
    selectedBlockId = null;
    drawerOpen = false;
  }

  // Tabs are locked while editing, but a link can still change the query string. The draft must
  // never end up in another dashboard.
  $effect(() => {
    if (editing && current?.id !== editingId) stopEditing();
  });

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
    if (dirty && type !== 'leave' && !confirm(m.dashboards_unsaved_changes())) cancel();
  });

  function onBeforeUnload(event: BeforeUnloadEvent) {
    if (dirty) event.preventDefault();
  }

  // ---- Dashboards --------------------------------------------------------------------------

  function askName(
    title: string,
    confirmText: string,
    initialName: string,
    starterHubName?: string
  ) {
    return dialog.createDialog<DashboardNameResult | undefined>((resolve) => ({
      content: DialogDashboardName,
      props: {
        title,
        confirmText,
        initialName,
        starterHubName,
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
    // Without the own hubs, this could wrongly pick one that is shared with the user.
    const hub = ownHubsStatus.loaded ? starterHub(catalog) : undefined;
    const result = await askName(
      m.dashboards_name_dialog_create_title(),
      m.common_create(),
      dashboards.length === 0 ? m.dashboards_default_name() : '',
      hub?.name
    );
    if (!result) return;
    const starter = result.starter && hub ? starterLayout(hub) : null;
    try {
      const created = await createDashboard(result.name, starter ?? emptyLayout());
      toast.success(m.dashboards_toast_created());
      await goto(resolve(`dashboards?d=${created.id}`), { replace: true, reset: false });
      // A starter dashboard is ready to use; an empty one needs blocks first.
      if (!starter && !incomplete) startEditing();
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

  async function duplicate() {
    if (!current) return;
    const suffixed = m.dashboards_copy_name({ name: current.name });
    await addDashboard(
      suffixed.length <= DASHBOARD_NAME_MAX_LENGTH ? suffixed : current.name,
      withNewIds(cloneLayout(current.layout))
    );
  }

  async function addDashboard(name: string, layout: DashboardLayout) {
    if (atLimit) {
      toast.error(m.dashboards_limit_reached({ max: MAX_DASHBOARDS }));
      return;
    }
    try {
      const created = await createDashboard(name, layout);
      toast.success(m.dashboards_toast_created());
      await goto(resolve(`dashboards?d=${created.id}`), { replace: true, reset: false });
    } catch (error) {
      await handleApiError(error);
    }
  }

  function exportCurrent() {
    if (!current) return;
    const url = URL.createObjectURL(
      new Blob([exportDashboard(current)], { type: 'application/json' })
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = exportFileName(current.name);
    link.click();
    URL.revokeObjectURL(url);
  }

  let fileInput = $state<HTMLInputElement>();

  async function importFile(event: Event & { currentTarget: HTMLInputElement }) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    const text = await file.text().catch(() => '');
    // Allow picking the same file again.
    input.value = '';
    const imported = importDashboard(text, DASHBOARD_NAME_MAX_LENGTH);
    if (!imported) {
      toast.error(m.dashboards_import_invalid());
      return;
    }
    await addDashboard(imported.name, imported.layout);
  }

  // ---- Blocks ------------------------------------------------------------------------------

  /** Room the block panel and a usable grid need next to each other; less gets a drawer instead. */
  const DOCK_MIN_WIDTH = 1000;
  let pageWidth = $state(0);
  const docked = $derived(editing && pageWidth >= DOCK_MIN_WIDTH);

  let selectedBlockId = $state<string | null>(null);
  const selected = $derived(draft?.widgets.find((w) => w.id === selectedBlockId));
  let drawerOpen = $state(false);
  let panel = $state<BlockPanel>();

  /** Offers the types of new blocks. */
  function openAddBlock() {
    if (!current) return;
    if (!editing) startEditing();
    selectedBlockId = null;
    if (!docked) drawerOpen = true;
  }

  function configureBlock(id: string) {
    selectedBlockId = id;
    if (docked) panel?.focus();
    else drawerOpen = true;
  }

  async function addBlock(view: WidgetView) {
    if (!draft) return;
    const id = crypto.randomUUID();
    const source = defaultSource(catalog, view);
    const mode = 'combined';
    const size = defaultWidgetSize(source, mode, view);
    const presets = view === 'presets' ? [defaultPreset()] : [];
    history?.set(appendWidget(draft, { id, title: null, source, view, mode, presets, ...size }));
    selectedBlockId = id;
    await reveal(id);
  }

  /** New blocks go wherever there is room, which may be out of view. */
  async function reveal(id: string) {
    await tick();
    document
      .querySelector(`[data-widget-id="${CSS.escape(id)}"]`)
      ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  async function duplicateBlock(id: string) {
    if (!draft) return;
    const newId = crypto.randomUUID();
    history?.set(duplicateWidget(draft, id, newId));
    selectedBlockId = newId;
    await reveal(newId);
  }

  function changeBlock(id: string, config: WidgetConfig) {
    const widget = draft?.widgets.find((w) => w.id === id);
    if (!draft || !widget) return;
    let widgets = draft.widgets.map((w) => (w.id === id ? { ...w, ...config } : w));
    // A block that still has its default size gets the one that fits its new content.
    const before = defaultWidgetSize(widget.source, widget.mode, widget.view);
    const after = defaultWidgetSize(config.source, config.mode, config.view);
    if (widget.w === before.w && widget.h === before.h) {
      widgets = placeWidget(widgets, id, { x: widget.x, y: widget.y, ...after });
    }
    // Typing is one step; everything else is one per change.
    const typed =
      config.title !== widget.title
        ? 'title'
        : config.view === widget.view && config.presets.length === widget.presets.length
          ? config.presets.findIndex(
              (p, i) => JSON.stringify(p) !== JSON.stringify(widget.presets[i])
            )
          : -1;
    history?.set({ ...draft, widgets }, typed === -1 ? undefined : `${id}:${typed}`);
  }

  function removeBlock(id: string) {
    if (draft) history?.set(removeWidget(draft, id));
  }

  function onGridChange(widgets: Widget[]) {
    if (draft) history?.set({ ...draft, widgets });
  }

  function onMoveNarrow(id: string, direction: -1 | 1) {
    if (draft) history?.set(moveInNarrowOrder(draft, id, direction));
  }

  function onKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape' && fullscreen && !event.defaultPrevented) {
      void setFullscreen(false);
      return;
    }
    if (!history || saving || !(event.ctrlKey || event.metaKey) || event.altKey) return;
    // Text fields and dialogs have their own undo.
    const target = event.target as HTMLElement | null;
    if (target?.closest?.('input, textarea, [contenteditable], [role="dialog"]')) return;
    const key = event.key.toLowerCase();
    if (key === 'z' && !event.shiftKey) history.undo();
    else if (key === 'y' || (key === 'z' && event.shiftKey)) history.redo();
    else return;
    event.preventDefault();
  }

  // ---- Fullscreen --------------------------------------------------------------------------

  let fullscreen = $state(false);

  /**
   * Covers the app instead of only asking the browser for fullscreen: that also hides our own
   * navigation, and phones without the browser API still get the larger view.
   */
  async function setFullscreen(on: boolean) {
    fullscreen = on;
    try {
      if (on) await document.documentElement.requestFullscreen?.();
      else if (document.fullscreenElement) await document.exitFullscreen();
    } catch {
      // Refused by the browser; the covering view works without it.
    }
  }

  // Keep a dashboard on a stand from going dark. The lock is lost whenever the page is hidden.
  $effect(() => {
    if (!fullscreen || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | undefined;
    let done = false;
    const acquire = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        lock = await navigator.wakeLock.request('screen');
        if (done) await lock.release();
      } catch {
        // Not allowed, e.g. on low battery.
      }
    };
    void acquire();
    document.addEventListener('visibilitychange', acquire);
    return () => {
      done = true;
      document.removeEventListener('visibilitychange', acquire);
      void lock?.release();
    };
  });

  onMount(() => () => {
    if (fullscreen) void setFullscreen(false);
  });
</script>

<svelte:window onbeforeunload={onBeforeUnload} onkeydown={onKeydown} />
<svelte:document
  onfullscreenchange={() => {
    // Left through the browser, e.g. with Escape.
    if (!document.fullscreenElement) fullscreen = false;
  }}
/>

<input
  bind:this={fileInput}
  type="file"
  accept=".json,application/json"
  class="hidden"
  onchange={importFile}
/>

{#snippet blockPanel(onclose?: () => void)}
  <BlockPanel
    bind:this={panel}
    {catalog}
    widget={selected}
    revision={history?.jumps ?? 0}
    onadd={addBlock}
    onchange={changeBlock}
    {onclose}
  />
{/snippet}

<Sheet.Root bind:open={() => editing && !docked && drawerOpen, (open) => (drawerOpen = open)}>
  <Sheet.Content
    class="gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-md"
    aria-label={selected ? m.dashboards_block_configure() : m.dashboards_add_block()}
  >
    {@render blockPanel()}
  </Sheet.Content>
</Sheet.Root>

<!-- The dashboard scrolls on its own, so the panel next to it always fills the height. -->
<!-- While saving nothing can be changed, as it would be missing from what was sent. -->
<div class="flex h-full" bind:clientWidth={pageWidth} inert={saving}>
  <div class="min-w-0 flex-1 overflow-x-hidden overflow-y-auto" data-dashboard-scroll>
    <Container class={docked ? 'sm:px-6' : undefined}>
      <!-- The header only has room for content on the right, so it's stretched to start at the title. -->
      <PageHeader
        title={m.dashboards_title()}
        subtitle={m.dashboards_subtitle()}
        class="[&_h1+div]:ml-0 [&_h1+div]:grow"
      >
        <Badge variant="secondary" class="mr-auto">{m.common_beta()}</Badge>
        {#if !loading && current}
          <div class="flex flex-wrap items-center gap-1">
            {#if editing}
              <Button
                variant="ghost"
                size="sm"
                aria-label={m.dashboards_undo()}
                title={m.dashboards_undo()}
                disabled={!history?.canUndo}
                onclick={() => history?.undo()}
              >
                <Undo2 class="size-4" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                aria-label={m.dashboards_redo()}
                title={m.dashboards_redo()}
                disabled={!history?.canRedo}
                onclick={() => history?.redo()}
              >
                <Redo2 class="size-4" />
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onclick={openAddBlock}
                disabled={docked && !selected}
              >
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
              <Button
                variant="ghost"
                size="sm"
                aria-label={m.dashboards_fullscreen()}
                title={m.dashboards_fullscreen()}
                onclick={() => setFullscreen(true)}
              >
                <Maximize class="size-4" />
              </Button>
            {/if}
            <DropdownMenu.Root>
              <DropdownMenu.Trigger>
                {#snippet child({ props })}
                  <Button
                    {...props}
                    variant="ghost"
                    size="sm"
                    aria-label={m.dashboards_more_actions()}
                  >
                    <Ellipsis class="size-4" />
                  </Button>
                {/snippet}
              </DropdownMenu.Trigger>
              <DropdownMenu.Content align="end">
                <DropdownMenu.Item class="cursor-pointer" onclick={rename}>
                  <Type class="size-4" />
                  {m.dashboards_rename()}
                </DropdownMenu.Item>
                {#if !editing}
                  <DropdownMenu.Item class="cursor-pointer" onclick={duplicate} disabled={atLimit}>
                    <Copy class="size-4" />
                    {m.dashboards_duplicate()}
                  </DropdownMenu.Item>
                  {#if dashboards.length > 1}
                    <DropdownMenu.Separator />
                    <DropdownMenu.Item
                      class="cursor-pointer"
                      disabled={currentIndex <= 0}
                      onclick={() => current && prefs.move(dashboards, current.id, -1)}
                    >
                      <ArrowLeft class="size-4" />
                      {m.dashboards_move_left()}
                    </DropdownMenu.Item>
                    <DropdownMenu.Item
                      class="cursor-pointer"
                      disabled={currentIndex >= dashboards.length - 1}
                      onclick={() => current && prefs.move(dashboards, current.id, 1)}
                    >
                      <ArrowRight class="size-4" />
                      {m.dashboards_move_right()}
                    </DropdownMenu.Item>
                  {/if}
                  <DropdownMenu.Separator />
                  <DropdownMenu.Item class="cursor-pointer" onclick={exportCurrent}>
                    <Download class="size-4" />
                    {m.dashboards_export()}
                  </DropdownMenu.Item>
                  <DropdownMenu.Item
                    class="cursor-pointer"
                    disabled={atLimit}
                    onclick={() => fileInput?.click()}
                  >
                    <Upload class="size-4" />
                    {m.dashboards_import()}
                  </DropdownMenu.Item>
                {/if}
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
              <Button variant="ghost" onclick={() => fileInput?.click()}>
                <Upload class="size-4" />
                {m.dashboards_import()}
              </Button>
            </EmptyState>
          {:else}
            <div
              class={fullscreen
                ? 'bg-background fixed inset-0 z-40 flex flex-col gap-4 overflow-y-auto p-4'
                : 'contents'}
            >
              <!-- Dashboard tabs -->
              <div class="flex w-full items-center gap-1">
                <UnderlineTabs.Root bind:value={() => current.id, select} class="min-w-0">
                  <UnderlineTabs.List>
                    {#each dashboards as dashboard (dashboard.id)}
                      <UnderlineTabs.Trigger
                        value={dashboard.id}
                        disabled={editing && dashboard.id !== current.id}
                      >
                        {dashboard.name}
                      </UnderlineTabs.Trigger>
                    {/each}
                  </UnderlineTabs.List>
                </UnderlineTabs.Root>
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
                {#if fullscreen}
                  <Button
                    variant="ghost"
                    size="sm"
                    class="ml-auto shrink-0"
                    aria-label={m.dashboards_exit_fullscreen()}
                    title={m.dashboards_exit_fullscreen()}
                    onclick={() => setFullscreen(false)}
                  >
                    <Minimize class="size-4" />
                  </Button>
                {/if}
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
                  {#if !docked}
                    <Button size="lg" onclick={openAddBlock} disabled={incomplete}>
                      <Plus class="size-4" />
                      {m.dashboards_add_block()}
                    </Button>
                  {/if}
                </EmptyState>
              {:else}
                <DashboardGrid
                  widgets={layout.widgets}
                  narrowWidgets={narrowWidgets(layout)}
                  {catalog}
                  {editing}
                  {incomplete}
                  {docked}
                  selectedId={docked ? selectedBlockId : null}
                  onSelect={docked ? (id) => (selectedBlockId = id) : undefined}
                  bind:narrow
                  onchange={onGridChange}
                  {onMoveNarrow}
                  onDuplicate={duplicateBlock}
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
            </div>
          {/if}
        </LoadedContent>
      {/if}
    </Container>
  </div>

  {#if docked}
    <aside
      class="bg-card flex w-88 shrink-0 flex-col border-l"
      aria-label={selected ? m.dashboards_block_configure() : m.dashboards_add_block()}
    >
      {@render blockPanel(() => (selectedBlockId = null))}
    </aside>
  {/if}
</div>
