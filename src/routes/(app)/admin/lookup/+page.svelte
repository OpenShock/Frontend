<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import { resolve } from '$app/paths';
  import { type AdminResolvedIdDto, AdminResolvedIdType, adminResolveId } from '#lib/api/index.js';
  import Search from '@lucide/svelte/icons/search';
  import SearchX from '@lucide/svelte/icons/search-x';
  import { Container, EmptyState, PageHeader } from '@openshock/svelte-core/components';
  import { TextInput } from '@openshock/svelte-core/components/input';
  import { Badge } from '@openshock/svelte-core/components/ui/badge';
  import { Button } from '@openshock/svelte-core/components/ui/button';
  import * as Card from '@openshock/svelte-core/components/ui/card';
  import { handleApiError } from '#lib/errorhandling/apiErrorHandling.js';
  import { registerBreadcrumbs } from '#lib/state/breadcrumbs-state.svelte.js';

  const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  // Functions, not strings, so the labels follow a language switch.
  const TYPE_LABELS: Record<AdminResolvedIdType, () => string> = {
    [AdminResolvedIdType.User]: m.common_user,
    [AdminResolvedIdType.Hub]: m.admin_hub,
    [AdminResolvedIdType.Shocker]: m.admin_shocker,
    [AdminResolvedIdType.ApiToken]: m.admin_lookup_type_api_token,
    [AdminResolvedIdType.PublicShare]: m.admin_lookup_type_public_share,
    [AdminResolvedIdType.UserShareInvite]: m.admin_lookup_type_share_invite,
    [AdminResolvedIdType.ShockerShareCode]: m.admin_lookup_type_share_code,
  };

  registerBreadcrumbs(() => [{ label: m.sidebar_admin_lookup() }]);

  let input = $state('');
  let result = $state<AdminResolvedIdDto | null>(null);
  // The id the last finished lookup found nothing for.
  let notFoundId = $state<string | null>(null);
  let isSearching = $state(false);

  let id = $derived(input.trim());
  let valid = $derived(GUID.test(id));

  function lookup(event: SubmitEvent) {
    event.preventDefault();
    if (!valid || isSearching) return;

    const lookedUp = id;
    isSearching = true;
    adminResolveId({ path: { id: lookedUp } })
      .then((response) => {
        result = response;
        notFoundId = null;
      })
      .catch((error: unknown) =>
        // An unknown id is the page's own empty state, not an error toast.
        handleApiError(error, {
          fallback: (problem) => {
            if (problem.status !== 404) return false;
            result = null;
            notFoundId = lookedUp;
          },
        })
      )
      .finally(() => (isSearching = false));
  }
</script>

<Container>
  <PageHeader title={m.sidebar_admin_lookup()} subtitle={m.admin_lookup_subtitle()} />

  <div class="flex w-full min-w-0 flex-col gap-6">
    <form class="flex flex-wrap items-end gap-3" onsubmit={lookup}>
      <div class="min-w-0 flex-1">
        <TextInput
          label="ID"
          placeholder="00000000-0000-0000-0000-000000000000"
          bind:value={input}
        />
      </div>
      <Button type="submit" disabled={!valid || isSearching}>
        <Search />
        {m.admin_lookup_button()}
      </Button>
    </form>

    {#if notFoundId}
      <EmptyState
        icon={SearchX}
        title={m.admin_lookup_not_found_title()}
        description={m.admin_lookup_not_found_desc({ id: notFoundId })}
      />
    {:else if result}
      <Card.Root>
        <Card.Header>
          <Card.Title class="flex flex-wrap items-center gap-2">
            <Badge>{TYPE_LABELS[result.type]()}</Badge>
            <span class="min-w-0 truncate">{result.displayName ?? m.admin_lookup_unnamed()}</span>
          </Card.Title>
          <Card.Description class="font-mono">{result.id}</Card.Description>
        </Card.Header>
        <Card.Content>
          <dl class="grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2">
            <div class="flex min-w-0 flex-col">
              <dt class="text-muted-foreground text-xs">{m.common_user()}</dt>
              <dd class="truncate text-sm">
                <a class="underline" href={resolve(`admin/users/${result.userId}`)}>
                  {result.userName}
                </a>
                <span class="text-muted-foreground">({result.userEmail})</span>
              </dd>
              <dd class="text-muted-foreground truncate font-mono text-xs">{result.userId}</dd>
            </div>
            {#if result.hubId}
              <div class="flex min-w-0 flex-col">
                <dt class="text-muted-foreground text-xs">{m.admin_hub()}</dt>
                <dd class="truncate font-mono text-sm">
                  <a class="underline" href={resolve(`admin/hubs/${result.hubId}`)}>
                    {result.hubId}
                  </a>
                </dd>
              </div>
            {/if}
            {#if result.shockerId}
              <div class="flex min-w-0 flex-col">
                <dt class="text-muted-foreground text-xs">{m.admin_shocker()}</dt>
                <dd class="truncate font-mono text-sm">
                  <a class="underline" href={resolve(`admin/shockers/${result.shockerId}`)}>
                    {result.shockerId}
                  </a>
                </dd>
              </div>
            {/if}
          </dl>
        </Card.Content>
      </Card.Root>
    {/if}
  </div>
</Container>
