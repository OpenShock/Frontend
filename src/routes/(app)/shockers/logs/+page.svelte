<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import { shockerGetAllShockerLogs } from '#lib/api/index.js';
  import type { SortingState } from '@tanstack/svelte-table';
  import type { LogEntryWithHub } from '#lib/api/index.js';
  import { Container, PageHeader } from '@openshock/svelte-core/components';
  import { handleApiError } from '#lib/errorhandling/apiErrorHandling.js';
  import { onMount } from 'svelte';
  import {
    CreateColumnDefs,
    DurationRenderer,
    LocaleDateTimeRenderer,
    NumberRenderer,
    RenderBlueCell,
    RenderCell,
  } from '#lib/components/Table/ColumnUtils.js';
  import DataTable from '#lib/components/Table/DataTableTemplate.svelte';
  import PaginationFooter from '#lib/components/Table/PaginationFooter.svelte';
  import { Badge } from '@openshock/svelte-core/components/ui/badge';
  import { Button } from '@openshock/svelte-core/components/ui/button';
  import MultiSelectCombobox from '@openshock/svelte-core/components/multi-select-combobox/multi-select-combobox.svelte';
  import { registerBreadcrumbs } from '#lib/state/breadcrumbs-state.svelte.js';
  import { addShockEventListener, removeShockEventListener } from '#lib/signalr/handlers/Log.js';
  import { addLiveControlListener } from '#lib/signalr/handlers/LiveControlActive.js';
  import { ControlType } from '#lib/signalr/models/ControlType.js';
  import { ControlActivity } from '#lib/state/control-activity.svelte.js';
  import { ownHubs, refreshOwnHubs } from '#lib/state/hubs-state.svelte.js';
  import { createUrlFilters } from '#lib/utils/urlFilters.svelte.js';
  import { controlTypeLabel } from '#lib/i18n/control-type.js';
  import { features, type Features } from './data-table-features';

  registerBreadcrumbs(() => [
    { label: m.shockers_title(), href: 'shockers/own' },
    { label: m.shocker_logs_title() },
  ]);

  type LogRow = Omit<LogEntryWithHub, 'duration' | 'controlledBy'> & {
    /** Null while live control is still going. */
    duration: number | null;
    controlledBy: Pick<LogEntryWithHub['controlledBy'], 'name' | 'customName'>;
  };

  const DEFAULT_SORT_ID = 'createdOn';

  let logs = $state<LogEntryWithHub[]>([]);
  let sorting = $state<SortingState>([{ id: DEFAULT_SORT_ID, desc: true }]);

  let isFetching = $state(false);
  let requestedPage = $state(1);
  let page = $state(1);
  let total = $state(0);

  // Monotonic token so out-of-order responses are discarded: only the most
  // recently issued request is allowed to apply its result.
  let fetchToken = 0;

  // Row metrics — rows are single-line (whitespace-nowrap), so heights are
  // stable and we can size pages off them without measuring each row.
  const HEADER_HEIGHT = 40; // Table.Head (h-10)
  const ROW_HEIGHT = 37; // td p-2 (16) + text-sm line (20) + border-b (1)
  // The pagination footer and the gap above it share the measured area with the
  // table, so subtract them when working out how many rows actually fit.
  const FOOTER_ALLOWANCE = 64; // pagination footer (~40) + gap-6 (24)
  const MIN_PAGE_SIZE = 10;
  const DEFAULT_PAGE_SIZE = 25; // used before the viewport has been measured

  // Height available to the table, measured from the DOM (see markup binding).
  // The raw value updates continuously while resizing; we debounce it into
  // `settledViewportHeight` so pageSize (and the fetch it drives) only reacts
  // once the resize settles, instead of firing a request per pixel.
  let tableViewportHeight = $state(0);
  let settledViewportHeight = $state(0);

  $effect(() => {
    const height = tableViewportHeight;
    if (settledViewportHeight === 0) {
      // Apply the first real measurement immediately so we don't sit on the
      // default page size for a debounce interval on initial load.
      settledViewportHeight = height;
      return;
    }
    const timeout = setTimeout(() => (settledViewportHeight = height), 150);
    return () => clearTimeout(timeout);
  });

  // Fit as many rows as the viewport allows (clamped to a sane minimum) so the
  // table fills the screen and we request exactly the page size we can show.
  const pageSize = $derived.by(() => {
    if (settledViewportHeight <= 0) return DEFAULT_PAGE_SIZE;
    const usable = settledViewportHeight - HEADER_HEIGHT - FOOTER_ALLOWANCE;
    const rows = Math.floor(usable / ROW_HEIGHT);
    return Math.max(MIN_PAGE_SIZE, rows);
  });

  // Shocker filter synced to the URL (comma-separated list under ?shockerId=)
  // so it can be bookmarked / shared. Empty = no filter (all of the caller's
  // shockers).
  const filters = createUrlFilters({
    shockerId: { type: 'string' },
  } as const);

  const shockerOptions = $derived(
    ownHubs
      .values()
      .flatMap((hub) => hub.shockers)
      .map((shocker) => ({ value: shocker.id, label: shocker.name }))
      .toArray()
  );

  // Local selection bound to the combobox, which mutates the array in place, so
  // it needs a real $state target (not a derived getter/setter). Seeded from the
  // URL-synced filter.
  let selectedShockerIds = $state<string[]>(
    filters.shockerId ? filters.shockerId.split(',').filter(Boolean) : []
  );

  // Push selection changes back into the URL-synced filter and reset to the
  // first page so we never land on an out-of-range page for the narrowed set.
  $effect(() => {
    const joined = selectedShockerIds.length > 0 ? selectedShockerIds.join(',') : undefined;
    if (joined !== filters.shockerId) {
      filters.shockerId = joined;
      requestedPage = 1;
    }
  });

  const sortQuery = $derived(sorting.length > 0 ? sorting[0] : undefined);
  // Live updates only make sense on page 1 with the default newest-first sort,
  // otherwise prepending breaks the user's chosen ordering / page slice.
  const liveUpdatesActive = $derived(
    page === 1 && (!sortQuery || (sortQuery.id === DEFAULT_SORT_ID && sortQuery.desc))
  );

  function hubOf(shockerId: string) {
    for (const [hubId, hub] of ownHubs) {
      if (hub.shockers.some((s) => s.id === shockerId)) return { hubId, hubName: hub.name };
    }
    return { hubId: '', hubName: '' };
  }

  const matchesFilter = (shockerId: string) =>
    selectedShockerIds.length === 0 || selectedShockerIds.includes(shockerId);

  // Live control is only logged once it ends, so until then it's shown above the real logs.
  // These rows aren't part of the page or its total.
  const activity = new ControlActivity();
  const rows = $derived.by((): LogRow[] => {
    if (!liveUpdatesActive) return logs;
    const running = activity.active
      .filter((entry) => entry.duration === null && matchesFilter(entry.shockerId))
      .sort((a, b) => Temporal.Instant.compare(b.at, a.at))
      .map((entry) => ({
        id: `live-${entry.shockerId}`,
        ...hubOf(entry.shockerId),
        shockerId: entry.shockerId,
        shockerName: entry.shockerName,
        createdOn: entry.at,
        type: ControlType[entry.type] as LogRow['type'],
        controlledBy: { name: entry.by.name, customName: null },
        intensity: entry.intensity,
        duration: null,
        liveControl: true,
      }));
    return [...running, ...logs];
  });

  $effect(() => {
    const requested = requestedPage;
    const sort = sortQuery;
    const size = pageSize;
    const shockerIds = selectedShockerIds;

    const token = ++fetchToken;
    isFetching = true;
    shockerGetAllShockerLogs({
      query: {
        page: requested,
        pageSize: size,
        sort: sort?.id,
        sortDir: sort ? (sort.desc ? 'Desc' : 'Asc') : undefined,
        shockerIds: shockerIds.length > 0 ? shockerIds : undefined,
      },
    })
      .then((res) => {
        // Discard responses superseded by a newer request.
        if (token !== fetchToken) return;
        logs = res.items;
        page = res.page;
        total = res.totalCount;
      })
      .catch((err) => {
        if (token !== fetchToken) return;
        handleApiError(err);
      })
      .finally(() => {
        if (token === fetchToken) isFetching = false;
      });
  });

  onMount(() => {
    const listenerId = crypto.randomUUID();

    refreshOwnHubs().catch(handleApiError);

    addShockEventListener(listenerId, null, (sender, log) => {
      // Ends the running row. Other commands are logged right away and don't concern it.
      if (log.liveControl) activity.handle(sender, log);

      if (!liveUpdatesActive) return;
      // Honour the active shocker filter for live entries too.
      if (!matchesFilter(log.shocker.id)) return;

      const entry: LogEntryWithHub = {
        id: crypto.randomUUID(),
        ...hubOf(log.shocker.id),
        shockerId: log.shocker.id,
        shockerName: log.shocker.name,
        createdOn: Temporal.Instant.from(log.executedAt),
        type: ControlType[log.type] as LogEntryWithHub['type'],
        controlledBy: {
          id: sender.id,
          name: sender.name,
          image: sender.image,
          customName: sender.customName,
        },
        intensity: log.intensity,
        duration: log.duration,
        liveControl: log.liveControl ?? false,
      };
      logs = [entry, ...logs.slice(0, pageSize - 1)];
      total += 1;
    });

    const removeLiveListener = addLiveControlListener((sender, shockers) =>
      activity.handleLive(sender, shockers)
    );

    return () => {
      removeShockEventListener(listenerId);
      removeLiveListener();
      activity.destroy();
    };
  });

  const { CreateSortableColumnDef } = CreateColumnDefs<Features, LogRow>();

  const columns = [
    CreateSortableColumnDef('hubName', m.shocker_hub(), (h) => RenderCell(h)),
    CreateSortableColumnDef('shockerName', m.shocker_label(), (s) => RenderCell(s)),
    CreateSortableColumnDef(
      'createdOn',
      m.shocker_logs_col_time(),
      LocaleDateTimeRenderer,
      (a, b) => Temporal.Instant.compare(a, b)
    ),
    CreateSortableColumnDef('type', m.shocker_logs_col_type(), (t, row) =>
      row.liveControl
        ? {
            text: m.shocker_logs_type_live({ type: controlTypeLabel(t) }),
            title: m.shocker_logs_live_control_title(),
            color: 'blue',
          }
        : RenderCell(controlTypeLabel(t))
    ),
    CreateSortableColumnDef('controlledBy', m.shocker_logs_col_by(), (c) =>
      RenderCell(c.customName ?? c.name)
    ),
    CreateSortableColumnDef('intensity', m.control_intensity(), NumberRenderer),
    CreateSortableColumnDef('duration', m.control_duration(), (d) =>
      d === null ? { ...RenderBlueCell(m.common_live()), active: true } : DurationRenderer(d)
    ),
  ];
</script>

<Container>
  <PageHeader title={m.shocker_logs_title()} subtitle={m.shocker_logs_subtitle()}>
    <Badge
      variant={liveUpdatesActive ? 'default' : 'secondary'}
      class="gap-1.5"
      title={liveUpdatesActive ? m.shocker_logs_live_title() : m.shocker_logs_paused_title()}
    >
      <span class="relative flex size-2">
        {#if liveUpdatesActive}
          <span
            class="bg-success absolute inline-flex size-full animate-ping rounded-full opacity-75"
          ></span>
        {/if}
        <span
          class="relative inline-flex size-2 rounded-full {liveUpdatesActive
            ? 'bg-success'
            : 'bg-muted-foreground'}"
        ></span>
      </span>
      {liveUpdatesActive ? m.common_live() : m.common_paused()}
    </Badge>
  </PageHeader>
  <div class="flex min-h-0 w-full min-w-0 flex-1 flex-col gap-6">
    <div class="flex items-end gap-2">
      <div class="w-64">
        <MultiSelectCombobox
          bind:selected={selectedShockerIds}
          options={shockerOptions}
          label={m.shocker_logs_filter_label()}
          placeholder={m.shocker_logs_filter_placeholder()}
          selectText={m.shocker_logs_filter_all()}
          noMatchText={m.shocker_logs_filter_none()}
        />
      </div>
      {#if selectedShockerIds.length > 0}
        <Button variant="ghost" size="sm" onclick={() => (selectedShockerIds = [])}>
          {m.common_clear()}
        </Button>
      {/if}
    </div>
    <div class="flex min-h-0 flex-1 flex-col gap-6" bind:clientHeight={tableViewportHeight}>
      <DataTable
        data={rows}
        {columns}
        {features}
        mobileColumns={['shockerName', 'createdOn']}
        bind:sorting
        manualSorting
        loading={isFetching}
      />
      <PaginationFooter
        count={total}
        perPage={pageSize}
        bind:page={() => page, (p) => (requestedPage = p)}
        disabled={isFetching}
      />
    </div>
  </div>
</Container>
