<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import {
    publicGetPublicShare,
    shareLinksAddShocker,
    shareLinksEditShocker,
  } from '#lib/api/index.js';
  import type { PublicShareResponse } from '#lib/api/index.js';
  import { ExternalLink, Plus, Save, Zap } from '@lucide/svelte';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { Container, EmptyState, PageHeader } from '@openshock/svelte-core/components';
  import { Spinner } from '@openshock/svelte-core/components/ui/spinner';
  import { Button } from '@openshock/svelte-core/components/ui/button';
  import * as Avatar from '@openshock/svelte-core/components/ui/avatar';
  import * as Tooltip from '@openshock/svelte-core/components/ui/tooltip';
  import { handleApiError } from '#lib/errorhandling/apiErrorHandling.js';
  import { refreshOwnHubs } from '#lib/state/hubs-state.svelte.js';
  import { onMount } from 'svelte';
  import { toast } from 'svelte-sonner';
  import SharedDevice from './SharedDevice.svelte';
  import { registerBreadcrumbs } from '#lib/state/breadcrumbs-state.svelte.js';
  import DialogAddShocker from './dialog-add-shocker.svelte';
  import ShareLinkInput from '#lib/components/ShareLinkInput.svelte';
  import { encodeShortGuid } from '#lib/utils/short-guid.js';
  import { publicSharePath } from '#lib/utils/public-share.js';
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
    title={m.public_share_edit_title({ name: publicShareData?.name ?? m.common_loading() })}
    subtitle={m.public_share_edit_subtitle()}
  >
    <Button variant="outline" href={publicUrl}>
      <ExternalLink />
      {m.common_view()}
    </Button>
    <Button
      variant="outline"
      onclick={() => (showAddShockerModal = true)}
      disabled={isAddingShockers}
    >
      <Plus />{m.public_share_add_shocker()}
    </Button>

    <Button onclick={saveChanges} disabled={isSaving}>
      <Save />{isSaving ? m.common_saving() : m.common_save()}
    </Button>

    {#if publicShareData}
      <Tooltip.Root>
        <Tooltip.Trigger>
          <span
            class="outline-muted-foreground/50 ml-2 flex flex-row items-center rounded-md px-3 py-1.5 outline-1"
          >
            <Avatar.Root class="h-8 w-8">
              <Avatar.Image src={publicShareData.author.image} alt={m.common_user_avatar()} />
              <Avatar.Fallback>
                {publicShareData.author.name.charAt(0)}
              </Avatar.Fallback>
            </Avatar.Root>
            <p class="ml-3 text-sm">{publicShareData.author.name}</p>
          </span>
        </Tooltip.Trigger>
        <Tooltip.Content>
          <p>{m.common_shared_by()}</p>
        </Tooltip.Content>
      </Tooltip.Root>
    {/if}
  </PageHeader>

  <div class="flex min-h-0 w-full min-w-0 flex-1 flex-col gap-6">
    {#if publicShareData}
      <ShareLinkInput path={publicSharePath(publicShareData)} />
    {:else if shareId}
      <ShareLinkInput path="s/{encodeShortGuid(shareId)}" />
    {/if}

    {#if publicShareData}
      {#key publicShareData.id}
        <ShareSettingsCard bind:share={publicShareData} />
        <SharePasswordCard bind:share={publicShareData} />
      {/key}
    {/if}

    {#await publicShareRequest}
      <div class="flex h-full w-full items-center justify-center">
        <Spinner class="text-muted-foreground size-8" />
      </div>
    {:then}
      {#if publicShareData?.devices?.length && shareId}
        <div class="flex flex-col gap-8">
          {#each publicShareData.devices as device, i (device.id)}
            <SharedDevice {shareId} bind:device={publicShareData.devices[i]} {onShockerRemoved} />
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
    {:catch error}
      <div class="flex h-full w-full flex-col items-center justify-center">
        <p>{m.public_share_load_failed()}</p>
        <pre>{error.message}</pre>
      </div>
    {/await}
  </div>
</Container>
