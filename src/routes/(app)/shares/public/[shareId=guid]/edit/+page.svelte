<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import {
    publicGetPublicShare,
    shareLinksAddShocker,
    shareLinksEditShocker,
  } from '#lib/api/index.js';
  import type { PublicShareResponse } from '#lib/api/index.js';
  import { ExternalLink, Plus, Zap } from '@lucide/svelte';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { Container, EmptyState, PageHeader } from '@openshock/svelte-core/components';
  import { Spinner } from '@openshock/svelte-core/components/ui/spinner';
  import { Button } from '@openshock/svelte-core/components/ui/button';
  import * as Card from '@openshock/svelte-core/components/ui/card';
  import { handleApiError } from '#lib/errorhandling/apiErrorHandling.js';
  import { refreshOwnHubs } from '#lib/state/hubs-state.svelte.js';
  import { onMount } from 'svelte';
  import { toast } from 'svelte-sonner';
  import SharedDevice from './SharedDevice.svelte';
  import ListSkeleton from '#lib/components/loading/ListSkeleton.svelte';
  import LoadedContent from '#lib/components/loading/LoadedContent.svelte';
  import { registerBreadcrumbs } from '#lib/state/breadcrumbs-state.svelte.js';
  import DialogAddShocker from './dialog-add-shocker.svelte';
  import ShareSettingsCard from './share-settings-card.svelte';
  import SharePasswordCard from './share-password-card.svelte';

  let publicShareRequest = $state<Promise<PublicShareResponse>>(getPublicShare());
  let publicShareData = $state<PublicShareResponse | null>(null);
  let showAddShockerModal = $state(false);
  let isSaving = $state(false);
  let isAddingShockers = $state(false);

  const shareId = $derived(page.params.shareId);
  const publicUrl = $derived(resolve(`shares/public/${shareId}`));

  registerBreadcrumbs(() => [
    { label: m.sidebar_public_shares(), href: 'shares/public' },
    { label: publicShareData?.name ?? m.common_edit() },
  ]);

  onMount(() => {
    refreshOwnHubs();
  });

  async function getPublicShare(): Promise<PublicShareResponse> {
    const id = page.params.shareId;
    if (!id) throw new Error('No share ID provided');

    const response = await publicGetPublicShare({ path: { publicShareId: id } });
    if (!response.data) throw new Error('No data received');
    publicShareData = response.data;
    return response.data;
  }

  async function saveChanges() {
    if (!publicShareData || !shareId || isSaving) return;
    isSaving = true;

    try {
      const allShockers = publicShareData.devices?.flatMap((d) => d.shockers) ?? [];

      const updatePromises = allShockers.map((shocker) =>
        shareLinksEditShocker({
          path: { publicShareId: shareId, shockerId: shocker.id },
          body: { permissions: shocker.permissions, limits: shocker.limits },
        })
      );

      await Promise.all(updatePromises);
      toast.success(m.common_toast_saved());
    } catch (error) {
      handleApiError(error);
    } finally {
      isSaving = false;
    }
  }

  async function onAddedShockers(shockers: { id: string; name: string }[]) {
    if (!shareId || isAddingShockers) return;
    showAddShockerModal = false;
    isAddingShockers = true;

    try {
      const addPromises = shockers.map((s) =>
        shareLinksAddShocker({ path: { publicShareId: shareId, shockerId: s.id } })
      );

      await Promise.all(addPromises);
      toast.success(m.public_share_toast_added({ count: shockers.length }));

      publicShareRequest = getPublicShare();
    } catch (error) {
      handleApiError(error);
    } finally {
      isAddingShockers = false;
    }
  }

  function onShockerRemoved(shockerId: string) {
    if (!publicShareData?.devices) return;

    for (const device of publicShareData.devices) {
      const index = device.shockers.findIndex((s) => s.id === shockerId);
      if (index !== -1) {
        device.shockers.splice(index, 1);
        break;
      }
    }

    publicShareData.devices = publicShareData.devices.filter((d) => d.shockers.length > 0);
  }
</script>

<DialogAddShocker bind:open={showAddShockerModal} {onAddedShockers} />

<Container>
  <PageHeader
    title={publicShareData?.name ?? m.common_loading()}
    subtitle={m.public_share_edit_page_subtitle()}
  >
    <Button variant="outline" href={publicUrl}>
      <ExternalLink />
      {m.common_view()}
    </Button>
  </PageHeader>

  <div class="grid w-full gap-6 lg:grid-cols-2">
    {#if publicShareData}
      {#key publicShareData.id}
        <ShareSettingsCard bind:share={publicShareData} />
        <SharePasswordCard bind:share={publicShareData} />
      {/key}
    {/if}

    <Card.Root class="lg:col-span-2">
      <Card.Header>
        <Card.Title>{m.public_share_shockers_title()}</Card.Title>
        <Card.Description>{m.public_share_shockers_desc()}</Card.Description>
        <Card.Action>
          <Button
            variant="outline"
            onclick={() => (showAddShockerModal = true)}
            disabled={isAddingShockers}
          >
            <Plus />{m.public_share_add_shocker()}
          </Button>
        </Card.Action>
      </Card.Header>
      <Card.Content>
        {#await publicShareRequest}
          <ListSkeleton />
        {:then}
          <LoadedContent>
            {#if publicShareData?.devices?.length && shareId}
              <div class="flex flex-col gap-8">
                {#each publicShareData.devices as device, i (device.id)}
                  <SharedDevice
                    {shareId}
                    bind:device={publicShareData.devices[i]}
                    {onShockerRemoved}
                  />
                {/each}
              </div>
            {:else}
              <EmptyState
                icon={Zap}
                title={m.public_share_empty_shockers_title()}
                description={m.public_share_empty_shockers_desc()}
              >
                <Button onclick={() => (showAddShockerModal = true)} disabled={isAddingShockers}>
                  <Plus />{m.public_share_add_shocker()}
                </Button>
              </EmptyState>
            {/if}
          </LoadedContent>
        {:catch error}
          <div class="flex w-full flex-col items-center justify-center py-8">
            <p>{m.public_share_load_failed()}</p>
            <pre>{error.message}</pre>
          </div>
        {/await}
      </Card.Content>
      {#if publicShareData?.devices?.length}
        <Card.Footer>
          <Button onclick={saveChanges} disabled={isSaving}>
            {#if isSaving}<Spinner class="size-4" />{/if}
            {m.common_save_changes()}
          </Button>
        </Card.Footer>
      {/if}
    </Card.Root>
  </div>
</Container>
