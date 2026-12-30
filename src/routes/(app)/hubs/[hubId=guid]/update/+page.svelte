<script lang="ts" module>
  import { m } from '#lib/paraglide/messages.js';
  import { formatRelativeTime, intlLocale } from '#lib/i18n/intl.js';
  import { OtaUpdateStatus } from '#lib/api/index.js';
  import { OtaUpdateProgressTask } from '#lib/signalr/models/OtaUpdateProgressTask.js';

  // Task weights for weighted total progress (7 tasks, sums to 100)
  const TASK_WEIGHTS = [4, 2, 22, 2, 49, 1, 20];
  const TASK_OFFSETS = [0, 4, 6, 28, 30, 79, 80];

  const TASK_LABELS: Record<OtaUpdateProgressTask, () => string> = {
    [OtaUpdateProgressTask.FetchingMetadata]: m.hub_update_task_metadata,
    [OtaUpdateProgressTask.PreparingForUpdate]: m.hub_update_task_preparing,
    [OtaUpdateProgressTask.FlashingFilesystem]: m.hub_update_task_flash_fs,
    [OtaUpdateProgressTask.VerifyingFilesystem]: m.hub_update_task_verify_fs,
    [OtaUpdateProgressTask.FlashingApplication]: m.hub_update_task_flash_app,
    [OtaUpdateProgressTask.MarkingApplicationBootable]: m.hub_update_task_bootable,
    [OtaUpdateProgressTask.Rebooting]: m.hub_update_task_rebooting,
  };

  const STATUS_LABELS: Record<OtaUpdateStatus, () => string> = {
    [OtaUpdateStatus.Started]: m.hub_update_status_started,
    [OtaUpdateStatus.Running]: m.hub_update_status_running,
    [OtaUpdateStatus.Finished]: m.hub_update_status_finished,
    [OtaUpdateStatus.Error]: m.hub_update_status_error,
    [OtaUpdateStatus.Timeout]: m.hub_update_status_timeout,
  };

  function calcTotalProgress(task: OtaUpdateProgressTask, progress: number): number {
    return TASK_OFFSETS[task] + progress * TASK_WEIGHTS[task];
  }

  function getStatusBadgeVariant(
    status: OtaUpdateStatus
  ): 'default' | 'secondary' | 'destructive' | 'outline' {
    switch (status) {
      case OtaUpdateStatus.Finished:
        return 'default';
      case OtaUpdateStatus.Running:
      case OtaUpdateStatus.Started:
        return 'secondary';
      case OtaUpdateStatus.Error:
      case OtaUpdateStatus.Timeout:
        return 'destructive';
      default:
        return 'outline';
    }
  }

  // Simulated reboot progress (last 20%) — hub goes offline so no more events
  const REBOOT_DURATION_MS = 10_000;
  const REBOOT_INTERVAL_MS = 100;
</script>

<script lang="ts">
  import { devicesOtaGetOtaUpdateHistory, type OtaItem } from '#lib/api/index.js';
  import { CircleCheck, CircleX, CloudDownload, RotateCcw, TriangleAlert } from '@lucide/svelte';
  import { page } from '$app/state';
  import { ParaglideMessage } from '@inlang/paraglide-js-svelte';
  import FirmwareChannelSelector from '#lib/components/FirmwareChannelSelector.svelte';
  import { Badge } from '@openshock/svelte-core/components/ui/badge';
  import { Button } from '@openshock/svelte-core/components/ui/button';
  import * as Card from '@openshock/svelte-core/components/ui/card';
  import * as Dialog from '@openshock/svelte-core/components/ui/dialog';
  import { Progress } from '@openshock/svelte-core/components/ui/progress';
  import * as Table from '@openshock/svelte-core/components/ui/table';
  import { handleApiError } from '#lib/errorhandling/apiErrorHandling.js';
  import { getConnection } from '#lib/signalr/user.svelte.js';
  import { serializeOtaInstallMessage } from '#lib/signalr/serializers/OtaInstall.js';
  import CardsSkeleton from '#lib/components/loading/CardsSkeleton.svelte';
  import LoadedContent from '#lib/components/loading/LoadedContent.svelte';
  import { registerBreadcrumbs } from '#lib/state/breadcrumbs-state.svelte.js';
  import {
    HubOnlineState,
    onlineHubs,
    ownHubs,
    refreshOwnHubs,
  } from '#lib/state/hubs-state.svelte.js';
  import { cn, NumberToHexPadded } from '@openshock/svelte-core/utils';
  import { onMount } from 'svelte';
  import type { FirmwareChannel } from '#lib/api/firmwareCDN.js';
  import { Container, PageHeader } from '@openshock/svelte-core/components';

  let hubLoaded = $state(false);
  let otaLogs = $state<OtaItem[]>([]);
  let version = $state<string | null>(null);
  let confirmOpen = $state(false);
  let channel = $state<FirmwareChannel>('stable');

  let hub = $derived.by<HubOnlineState | null>(() => {
    if (!hubLoaded) return null;
    const hubId = page.params.hubId ?? '';
    return onlineHubs.get(hubId) ?? new HubOnlineState(hubId, false, null);
  });

  let hubName = $derived(ownHubs.get(page.params.hubId ?? '')?.name ?? m.hub_update_unknown_hub());

  let isUpdating = $derived(hub?.otaInstall !== null && hub?.otaInstall !== undefined);

  let rebootProgress = $state(0);
  let rebootInterval: ReturnType<typeof setInterval> | null = null;

  function stopRebootTimer() {
    if (rebootInterval !== null) {
      clearInterval(rebootInterval);
      rebootInterval = null;
    }
    rebootProgress = 0;
  }

  $effect(() => {
    const isRebooting = hub?.otaInstall?.task === OtaUpdateProgressTask.Rebooting;
    if (isRebooting && rebootInterval === null) {
      rebootProgress = 0;
      const step = REBOOT_INTERVAL_MS / REBOOT_DURATION_MS;
      rebootInterval = setInterval(() => {
        rebootProgress = Math.min(rebootProgress + step, 1);
        if (rebootProgress >= 1 && rebootInterval !== null) {
          clearInterval(rebootInterval);
          rebootInterval = null;
        }
      }, REBOOT_INTERVAL_MS);
    } else if (!isRebooting) {
      stopRebootTimer();
    }

    return stopRebootTimer;
  });

  let totalProgress = $derived.by(() => {
    if (!hub?.otaInstall) return 0;
    if (hub.otaInstall.task === OtaUpdateProgressTask.Rebooting) {
      return (
        TASK_OFFSETS[OtaUpdateProgressTask.Rebooting] +
        rebootProgress * TASK_WEIGHTS[OtaUpdateProgressTask.Rebooting]
      );
    }
    return calcTotalProgress(hub.otaInstall.task, hub.otaInstall.progress);
  });

  let taskProgress = $derived.by(() => {
    if (hub?.otaInstall?.task === OtaUpdateProgressTask.Rebooting) {
      return rebootProgress * 100;
    }
    return (hub?.otaInstall?.progress ?? 0) * 100;
  });

  let currentTaskLabel = $derived(
    hub?.otaInstall ? (TASK_LABELS[hub.otaInstall.task]?.() ?? m.hub_update_unknown_task()) : ''
  );

  function startUpdate() {
    const hubId = page.params.hubId;
    const conn = getConnection();
    if (conn === null || !hubId || hub === null || version === null) return;
    // Clear any previous result
    const h = onlineHubs.get(hubId);
    if (h) h.otaResult = null;
    serializeOtaInstallMessage(conn, hubId, version);
    confirmOpen = false;
  }

  function resetResult() {
    const hubId = page.params.hubId;
    if (!hubId) return;
    const h = onlineHubs.get(hubId);
    if (h) h.otaResult = null;
  }

  let isLoading = $state<boolean>(false);
  function fetchOtaLogs(hubId: string | undefined) {
    if (hubId === undefined) {
      hubLoaded = false;
      isLoading = false;
      otaLogs = [];
      return;
    }

    isLoading = true;
    devicesOtaGetOtaUpdateHistory({ path: { deviceId: hubId } })
      .then((resp) => {
        if (resp.data === null) {
          hubLoaded = false;
          return;
        }

        hubLoaded = true;
        otaLogs = resp.data;
      })
      .catch(handleApiError)
      .finally(() => (isLoading = false));
  }

  $effect(() => fetchOtaLogs(page.params.hubId));

  registerBreadcrumbs(() => [
    { label: m.hubs_title(), href: 'hubs' },
    { label: hubName, href: 'hubs' },
    { label: m.hub_update_breadcrumb() },
  ]);

  onMount(refreshOwnHubs);
</script>

<Dialog.Root bind:open={() => confirmOpen, (o) => (confirmOpen = o)}>
  <Dialog.Content>
    <Dialog.Header>
      <Dialog.Title>{m.hub_update_confirm_title()}</Dialog.Title>
      <Dialog.Description>
        <ParaglideMessage
          message={m.hub_update_confirm_desc}
          inputs={{ name: hubName, version: version ?? '' }}
        >
          {#snippet strong({ children })}<strong>{@render children?.()}</strong>{/snippet}
        </ParaglideMessage>
        {#if channel !== 'stable'}
          <p class="text-warning mt-2">
            {m.hub_update_unstable_warning()}
          </p>
        {/if}
      </Dialog.Description>
    </Dialog.Header>
    <Dialog.Footer>
      <Button variant="outline" onclick={() => (confirmOpen = false)}>{m.common_cancel()}</Button>
      <Button onclick={startUpdate}>
        <CloudDownload class="size-4" />
        {m.hub_update_confirm()}
      </Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>

<Container>
  <PageHeader title={m.hub_update_title({ name: hubName })} subtitle={m.hub_update_subtitle()} />
  <div class="flex w-full min-w-0 flex-1 flex-col gap-6">
    {#if hub}
      <LoadedContent class="gap-6">
        <!-- Status -->
        <Card.Root>
          <Card.Header>
            <Card.Title class="text-base">{m.hub_update_status_title()}</Card.Title>
          </Card.Header>
          <Card.Content>
            <div class="flex flex-wrap items-center gap-3">
              {#if hub.isOnline}
                <Badge variant="default" class="bg-success">{m.common_online()}</Badge>
              {:else}
                <Badge variant="destructive">{m.common_offline()}</Badge>
              {/if}
              {#if hub.firmwareVersion}
                <span class="text-muted-foreground text-sm">
                  <ParaglideMessage
                    message={m.hub_update_firmware}
                    inputs={{ version: hub.firmwareVersion }}
                  >
                    {#snippet mono({ children })}<span class="font-mono">
                        {@render children?.()}
                      </span>{/snippet}
                  </ParaglideMessage>
                </span>
              {/if}
            </div>
          </Card.Content>
        </Card.Root>

        <!-- OTA Result -->
        {#if hub.otaResult}
          <div
            class={cn(
              'flex items-start gap-3 rounded-lg border p-4',
              hub.otaResult.success
                ? 'border-success/50 bg-success/10'
                : 'border-destructive/50 bg-destructive/10'
            )}
          >
            {#if hub.otaResult.success}
              <CircleCheck class="text-success mt-0.5 size-5 shrink-0" />
              <div class="flex flex-col gap-2">
                <p class="text-success font-medium">{m.hub_update_success()}</p>
                <div class="flex gap-2">
                  <Button variant="outline" size="sm" href="/hubs">{m.hub_update_back()}</Button>
                  <Button variant="outline" size="sm" onclick={resetResult}>
                    {m.hub_update_flash_again()}
                  </Button>
                </div>
              </div>
            {:else if hub.otaResult.rolledBack}
              <TriangleAlert class="text-warning mt-0.5 size-5 shrink-0" />
              <div class="flex flex-col gap-2">
                <p class="text-warning font-medium">{m.hub_update_rolled_back()}</p>
                <Button variant="outline" size="sm" onclick={resetResult}>
                  {m.common_try_again()}
                </Button>
              </div>
            {:else}
              <CircleX class="text-destructive mt-0.5 size-5 shrink-0" />
              <div class="flex flex-col gap-2">
                <p class="text-destructive font-medium">{hub.otaResult.message}</p>
                <Button variant="outline" size="sm" onclick={resetResult}>
                  {m.common_try_again()}
                </Button>
              </div>
            {/if}
          </div>
        {/if}

        <!-- Firmware Selector + Update Button -->
        {#if !isUpdating && !hub.otaResult}
          <Card.Root>
            <Card.Header>
              <Card.Title class="text-base">{m.hub_update_card_title()}</Card.Title>
              <Card.Description>{m.hub_update_card_desc()}</Card.Description>
            </Card.Header>
            <Card.Content class="flex flex-col gap-4">
              <FirmwareChannelSelector bind:channel bind:version disabled={!hub.isOnline} />

              <Button
                class="w-fit cursor-pointer"
                onclick={() => (confirmOpen = true)}
                disabled={getConnection() === null ||
                  hub === null ||
                  version === null ||
                  !hub.isOnline}
              >
                <CloudDownload class="size-4" />
                {m.hub_update_to({ version: version ?? '...' })}
              </Button>

              {#if !hub.isOnline}
                <p class="text-muted-foreground text-sm">{m.hub_update_must_be_online()}</p>
              {/if}
            </Card.Content>
          </Card.Root>
        {/if}

        <!-- Progress -->
        {#if isUpdating}
          <Card.Root>
            <Card.Header>
              <Card.Title class="text-base">
                {m.hub_update_updating_to({ version: hub.otaInstall?.version ?? '' })}
              </Card.Title>
            </Card.Header>
            <Card.Content class="flex flex-col gap-4">
              <div class="flex flex-col gap-3">
                <div class="grid grid-cols-[5rem_1fr] items-center gap-2">
                  <span class="text-muted-foreground text-sm font-medium">
                    {m.hub_update_total()}
                  </span>
                  <Progress value={totalProgress} />
                </div>
                <div class="grid grid-cols-[5rem_1fr] items-center gap-2">
                  <span class="text-muted-foreground text-sm font-medium">
                    {m.hub_update_task()}
                  </span>
                  <Progress value={taskProgress} />
                </div>
              </div>
              <p class="text-muted-foreground text-sm">{currentTaskLabel}</p>
            </Card.Content>
          </Card.Root>
        {/if}

        <!-- Logs -->
        <Card.Root>
          <Card.Header>
            <Card.Title class="flex items-center justify-between text-base">
              {m.hub_update_history()}
              <Button
                variant="outline"
                size="sm"
                onclick={() => fetchOtaLogs(page.params.hubId)}
                disabled={isLoading}
              >
                <RotateCcw class={cn('size-4', isLoading && 'animate-spin')} />
                {m.common_refresh()}
              </Button>
            </Card.Title>
          </Card.Header>
          <Card.Content>
            {#if otaLogs.length === 0}
              <p class="text-muted-foreground py-4 text-center text-sm">
                {m.hub_update_no_history()}
              </p>
            {:else}
              <Table.Root class="w-full">
                <Table.Header>
                  <Table.Row>
                    <Table.Head>{m.hub_update_col_id()}</Table.Head>
                    <Table.Head>{m.hub_update_col_started()}</Table.Head>
                    <Table.Head>{m.common_status()}</Table.Head>
                    <Table.Head>{m.common_version()}</Table.Head>
                    <Table.Head>{m.hub_update_col_message()}</Table.Head>
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {#each otaLogs as otaLog (otaLog.id)}
                    <Table.Row>
                      <Table.Cell class="text-muted-foreground font-mono text-xs">
                        {NumberToHexPadded(otaLog.id, 8)}
                      </Table.Cell>
                      <Table.Cell
                        class="text-sm"
                        title={otaLog.startedAt.toLocaleString(intlLocale())}
                      >
                        {formatRelativeTime(otaLog.startedAt)}
                      </Table.Cell>
                      <Table.Cell>
                        <Badge variant={getStatusBadgeVariant(otaLog.status)}>
                          {STATUS_LABELS[otaLog.status]?.() ?? otaLog.status}
                        </Badge>
                      </Table.Cell>
                      <Table.Cell class="font-mono text-sm">{otaLog.version}</Table.Cell>
                      <Table.Cell class="text-muted-foreground max-w-xs truncate text-sm">
                        {otaLog.message ?? '-'}
                      </Table.Cell>
                    </Table.Row>
                  {/each}
                </Table.Body>
              </Table.Root>
            {/if}
          </Card.Content>
        </Card.Root>
      </LoadedContent>
    {:else if isLoading}
      <CardsSkeleton label={m.hub_update_loading()} />
    {:else}
      <p class="text-muted-foreground">{m.hub_update_not_found()}</p>
    {/if}
  </div>
</Container>
