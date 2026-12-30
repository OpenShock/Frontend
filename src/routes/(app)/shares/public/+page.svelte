<script lang="ts" module>
  // Static class lookup — one copy per module, not one per instance.
  const expiryToneClasses = {
    neutral: 'text-muted-foreground ring-border',
    warning: 'text-warning ring-warning/30',
    danger: 'text-destructive ring-destructive/30',
  } as const;
</script>

<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import Plus from '@lucide/svelte/icons/plus';
  import LockKeyhole from '@lucide/svelte/icons/lock-keyhole';
  import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
  import Link2 from '@lucide/svelte/icons/link-2';
  import Clock from '@lucide/svelte/icons/clock';
  import CircleAlert from '@lucide/svelte/icons/circle-alert';
  import Infinity_ from '@lucide/svelte/icons/infinity';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { shareLinksList } from '#lib/api/index.js';
  import type { OwnPublicShareResponse } from '#lib/api/index.js';
  import { Container, EmptyState, PageHeader } from '@openshock/svelte-core/components';
  import { Button } from '@openshock/svelte-core/components/ui/button';
  import { handleApiError } from '#lib/errorhandling/apiErrorHandling.js';
  import ShareLinkInput from '#lib/components/ShareLinkInput.svelte';
  import { publicSharePath } from '#lib/utils/public-share.js';
  import { userState } from '#lib/state/user-state.svelte.js';
  import { onMount } from 'svelte';
  import DataTableActions from './data-table-actions.svelte';
  import LoadedContent from '#lib/components/loading/LoadedContent.svelte';
  import LoadingSkeleton from '#lib/components/loading/LoadingSkeleton.svelte';
  import { Skeleton } from '@openshock/svelte-core/components/ui/skeleton';
  import { registerBreadcrumbs } from '#lib/state/breadcrumbs-state.svelte.js';
  import CreatePublicShareDialog from './dialog-publicshare-create.svelte';
  import { formatRelativeInstant } from '#lib/utils/datetime.js';
  import { createNowTicker } from '@openshock/svelte-core/utils';

  registerBreadcrumbs(() => [{ label: m.sidebar_public_shares() }]);

  let data = $state<OwnPublicShareResponse[]>([]);
  let loading = $state(true);
  let showAddShareModal = $state<boolean>(false);

  const sortedShares = $derived(
    [...data].sort((a, b) => b.createdOn.epochMilliseconds - a.createdOn.epochMilliseconds)
  );

  function refreshPublicShares() {
    loading = true;
    shareLinksList()
      .then((publicShares) => {
        if (publicShares.data === null) {
          console.warn('Failed to get share links, but response was success!');
          return;
        }
        data = publicShares.data;
      })
      .catch(handleApiError)
      .finally(() => {
        loading = false;
      });
  }

  const clock = createNowTicker();

  function expiryInfo(expiresOn: Temporal.Instant | null | undefined) {
    if (!expiresOn) {
      return { label: m.public_share_never_expires(), tone: 'neutral' as const };
    }
    // Read from the ticker, not the clock directly: this is what makes the
    // badge flip to "Expired" on its own while the page is open.
    const now = clock.current;
    const isExpired = expiresOn.epochMilliseconds <= now.epochMilliseconds;
    if (isExpired) {
      return { label: m.public_share_expired(), tone: 'danger' as const };
    }
    return {
      label: m.common_expires({ time: formatRelativeInstant(expiresOn, now) }),
      tone: 'warning' as const,
    };
  }

  onMount(refreshPublicShares);
</script>

<CreatePublicShareDialog bind:open={showAddShareModal} onCreated={refreshPublicShares} />

<Container>
  <PageHeader title={m.sidebar_public_shares()} subtitle={m.public_shares_subtitle()}>
    <Button variant="outline" onclick={refreshPublicShares}>
      <RotateCcw />{m.common_refresh()}
    </Button>
    <Button onclick={() => (showAddShareModal = true)}><Plus />{m.public_shares_new()}</Button>
  </PageHeader>

  {#if loading && data.length === 0}
    <LoadingSkeleton
      class="grid grid-cols-1 gap-4 sm:grid-cols-[repeat(auto-fill,minmax(18rem,1fr))]"
    >
      {#each { length: 4 }, i (i)}
        <div class="border-border/60 bg-card flex flex-col gap-3 rounded-lg border p-4">
          <Skeleton class="h-6 w-2/3" />
          <Skeleton class="h-9 w-full" />
          <Skeleton class="h-4 w-1/2" />
        </div>
      {/each}
    </LoadingSkeleton>
  {:else}
    <LoadedContent>
      {#if sortedShares.length === 0}
        <EmptyState
          icon={Link2}
          title={m.public_shares_empty_title()}
          description={m.public_shares_empty_desc()}
        >
          <Button size="lg" onclick={() => (showAddShareModal = true)}>
            <Plus />{m.public_shares_new()}
          </Button>
        </EmptyState>
      {:else}
        <div
          class="grid w-full grid-cols-1 gap-4 sm:grid-cols-[repeat(auto-fill,minmax(18rem,1fr))]"
        >
          {#each sortedShares as share (share.id)}
            {@const exp = expiryInfo(share.expiresOn)}
            <div
              role="button"
              tabindex="0"
              onclick={() => goto(resolve(`shares/public/${share.id}`))}
              onkeydown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  goto(resolve(`shares/public/${share.id}`));
                }
              }}
              class="border-border/60 bg-card hover:border-primary/40 hover:bg-accent/30 group mx-auto flex w-full max-w-md cursor-pointer flex-col gap-3 rounded-lg border p-4 text-left transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none sm:mx-0 sm:max-w-none"
            >
              <div class="flex items-start justify-between gap-2">
                <h2
                  class="flex min-w-0 flex-1 items-center gap-1.5 text-base font-semibold"
                  title={share.name}
                >
                  {#if share.hasPassword}
                    <LockKeyhole
                      class="text-muted-foreground size-4 shrink-0"
                      aria-label={m.public_share_password_status_on()}
                    />
                  {/if}
                  <span class="truncate">{share.name}</span>
                </h2>
                <!-- Stop click bubbling so menu items don't trigger row navigate -->
                <div
                  role="presentation"
                  onclick={(e) => e.stopPropagation()}
                  onkeydown={(e) => e.stopPropagation()}
                  class="shrink-0"
                >
                  <DataTableActions publicShare={share} onChange={refreshPublicShares} />
                </div>
              </div>

              <div role="presentation" onclick={(e) => e.stopPropagation()}>
                <ShareLinkInput path={publicSharePath(share, userState.self?.name)} />
              </div>

              <div
                class="text-muted-foreground mt-auto flex items-center justify-between gap-2 pt-1 text-xs"
              >
                <span class="flex items-center gap-1.5" title={share.createdOn.toString()}>
                  <Clock class="size-3.5" />
                  {formatRelativeInstant(share.createdOn, clock.current)}
                </span>
                <span
                  class="flex items-center gap-1.5 rounded-full px-2 py-0.5 ring-1 ring-inset {expiryToneClasses[
                    exp.tone
                  ]}"
                  title={share.expiresOn?.toString() ?? m.public_share_no_expiry()}
                >
                  {#if exp.tone === 'neutral'}
                    <Infinity_ class="size-3.5" />
                  {:else if exp.tone === 'danger'}
                    <CircleAlert class="size-3.5" />
                  {:else}
                    <Clock class="size-3.5" />
                  {/if}
                  {exp.label}
                </span>
              </div>
            </div>
          {/each}
        </div>
      {/if}
    </LoadedContent>
  {/if}
</Container>
