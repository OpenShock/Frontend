<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import { EmptyState } from '@openshock/svelte-core/components';
  import * as Table from '@openshock/svelte-core/components/ui/table';
  import ListSkeleton from '#lib/components/loading/ListSkeleton.svelte';
  import LoadedContent from '#lib/components/loading/LoadedContent.svelte';
  import { registerBreadcrumbs } from '#lib/state/breadcrumbs-state.svelte.js';
  import { userSharesState, refreshUserShares } from '#lib/state/user-shares-state.svelte.js';
  import Share2 from '@lucide/svelte/icons/share-2';
  import EditShare from './edit-share.svelte';
  import UserShareItem from './user-share-item.svelte';

  registerBreadcrumbs(() => [{ label: m.user_shares_tab_shares() }]);

  let editShareDrawerOpen = $state(false);
  let editShareDrawerOpenCount = $state(0);
  let editIndex = $state(0);
  let refreshPromise = $state(refreshUserShares());

  function openEditDrawer(userShareIndex: number) {
    editIndex = userShareIndex;
    editShareDrawerOpenCount += 1;
    editShareDrawerOpen = true;
  }
</script>

{#key editShareDrawerOpenCount}
  {#if userSharesState.shares.outgoing[editIndex] !== undefined}
    <EditShare storeIndex={editIndex} bind:editDrawer={editShareDrawerOpen} />
  {/if}
{/key}

{#await refreshPromise}
  <ListSkeleton avatar />
{:then}
  <LoadedContent>
    {#if userSharesState.shares.outgoing.length === 0}
      <EmptyState
        icon={Share2}
        title={m.outgoing_shares_empty_title()}
        description={m.outgoing_shares_empty_desc()}
      />
    {:else}
      <div class="mb-6 overflow-y-auto rounded-md border">
        <Table.Root>
          <Table.Body>
            {#each userSharesState.shares.outgoing as userShare, i (userShare.id)}
              <UserShareItem storeIndex={i} onOpenEdit={() => openEditDrawer(i)} />
            {/each}
          </Table.Body>
        </Table.Root>
      </div>
    {/if}
  </LoadedContent>
{:catch error}
  <div class="text-destructive">Failed to load shares: {error.message}</div>
{/await}
