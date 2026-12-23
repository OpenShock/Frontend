<script lang="ts">
  import { page } from '$app/state';
  import type { AdminUserView } from '#lib/api/index.js';
  import { resolve } from '$app/paths';
  import { RoleType, adminGetUserById, adminRemoveUserAvatar } from '#lib/api/index.js';
  import AtSign from '@lucide/svelte/icons/at-sign';
  import Bot from '@lucide/svelte/icons/bot';
  import ImageOff from '@lucide/svelte/icons/image-off';
  import KeyRound from '@lucide/svelte/icons/key-round';
  import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
  import UserPen from '@lucide/svelte/icons/user-pen';
  import UserX from '@lucide/svelte/icons/user-x';
  import { Container, EmptyState, PageHeader } from '@openshock/svelte-core/components';
  import { dialog, type DialogRenderProps } from '@openshock/svelte-core/components/dialog-manager';
  import { Badge } from '@openshock/svelte-core/components/ui/badge';
  import { Button } from '@openshock/svelte-core/components/ui/button';
  import * as Card from '@openshock/svelte-core/components/ui/card';
  import * as Dialog from '@openshock/svelte-core/components/ui/dialog';
  import { Label } from '@openshock/svelte-core/components/ui/label';
  import { Textarea } from '@openshock/svelte-core/components/ui/textarea';
  import { handleApiError } from '#lib/errorhandling/apiErrorHandling.js';
  import CardsSkeleton from '#lib/components/loading/CardsSkeleton.svelte';
  import LoadedContent from '#lib/components/loading/LoadedContent.svelte';
  import { registerBreadcrumbs } from '#lib/state/breadcrumbs-state.svelte.js';
  import { formatRelativeInstant } from '#lib/utils/datetime.js';
  import { intlLocale } from '#lib/i18n/intl.js';
  import { createNowTicker } from '@openshock/svelte-core/utils';
  import { toast } from 'svelte-sonner';
  import SetEmailDialog from './dialog-set-email.svelte';
  import SetNameDialog from './dialog-set-name.svelte';
  import SetPasswordDialog from './dialog-set-password.svelte';
  import UserApiTokens from './user-api-tokens.svelte';
  import UserHistory from './user-history.svelte';
  import UserHubs from './user-hubs.svelte';

  const PRIVILEGED_ROLES: RoleType[] = [RoleType.Admin, RoleType.System];

  let user = $state<AdminUserView | null>(null);
  let notFound = $state(false);
  let hasLoaded = $state(false);
  let isFetching = $state(false);

  // Bumped to force a re-fetch after a mutation.
  let refreshNonce = $state(0);

  // Which user `user` holds. Deliberately not `$state`: the fetching effect
  // compares against it, and a reactive read there would make the effect
  // re-run on its own writes.
  let displayedUserId: string | undefined = undefined;

  let setNameOpen = $state(false);
  let setEmailOpen = $state(false);
  let setPasswordOpen = $state(false);
  let removeAvatarReason = $state('');

  const clock = createNowTicker();

  registerBreadcrumbs(() => [
    { label: 'Users', href: 'admin/users' },
    { label: user?.name ?? (hasLoaded ? 'Not found' : 'Loading...') },
  ]);

  $effect(() => {
    void refreshNonce; // re-run after a mutation
    const userId = page.params.userId;

    if (displayedUserId !== userId) {
      // Navigating to another user: the controls act on whatever `user` holds,
      // so the previous account must not stay on screen while the new one loads.
      displayedUserId = userId;
      user = null;
      notFound = false;
      hasLoaded = false;
    }

    if (!userId) {
      notFound = true;
      hasLoaded = true;
      return;
    }

    // A superseded request must not write to the page, or a slow response for
    // the previous user would overwrite the current one. The flag also covers
    // unmounting, where the abort rejection would otherwise raise a toast.
    let cancelled = false;
    const controller = new AbortController();

    isFetching = true;
    adminGetUserById({ path: { userId }, signal: controller.signal })
      .then((response) => {
        if (cancelled) return;
        user = response;
        notFound = false;
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        // A missing user is the page's own empty state, not an error toast.
        return handleApiError(error, {
          fallback: (problem) => {
            if (problem.status !== 404) return false;
            user = null;
            notFound = true;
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

  let isActivated = $derived(user?.activatedAt !== null);
  let isDeactivated = $derived(user?.deactivation != null);
  // Both endpoints answer 409 for an account that is deactivated or not yet activated.
  let canEditCredentials = $derived(isActivated && !isDeactivated);

  let stats = $derived.by(() => {
    if (!user) return [];
    const shockers = user.hubs.reduce((sum, hub) => sum + hub.shockers.length, 0);
    return [
      { label: 'Hubs', value: user.hubs.length.toLocaleString(intlLocale()) },
      { label: 'Shockers', value: shockers.toLocaleString(intlLocale()) },
      { label: 'API tokens', value: user.apiTokens.length.toLocaleString(intlLocale()) },
      { label: 'Control logs', value: user.shockerControlLogsCount.toLocaleString(intlLocale()) },
    ];
  });

  let details = $derived.by(() => {
    if (!user) return [];
    return [
      { label: 'User ID', value: user.id, mono: true },
      { label: 'Email', value: user.email },
      { label: 'Password hash', value: user.passwordHashType },
      {
        label: 'Created',
        value: `${user.createdAt.toLocaleString(intlLocale())} (${formatRelativeInstant(user.createdAt, clock.current)})`,
      },
      {
        label: 'Activated',
        value:
          user.activatedAt === null
            ? 'Not activated'
            : `${user.activatedAt.toLocaleString(intlLocale())} (${formatRelativeInstant(user.activatedAt, clock.current)})`,
      },
    ];
  });

  async function openRemoveAvatarDialog(target: AdminUserView) {
    removeAvatarReason = '';
    const reason = await dialog.open<AdminUserView, string | undefined>({
      data: target,
      contentSnippet: removeAvatarSnippet,
    });
    if (reason === undefined) return;
    try {
      await adminRemoveUserAvatar({
        path: { userId: target.id },
        query: { reason: reason.trim() || undefined },
      });
      toast.success('Removed avatar');
      refresh();
    } catch (error) {
      await handleApiError(error);
    }
  }
</script>

{#snippet removeAvatarSnippet({
  data,
  resolve,
  close,
}: DialogRenderProps<AdminUserView, string | undefined>)}
  <Dialog.Header>
    <Dialog.Title>Remove avatar</Dialog.Title>
    <Dialog.Description>
      Removes the avatar <strong>{data.name}</strong> uploaded. They are shown their Gravatar again, or
      the OpenShock icon if they turned Gravatar off. Nothing changes if they have no uploaded avatar.
    </Dialog.Description>
  </Dialog.Header>
  <div class="flex flex-col gap-2">
    <Label for="remove-avatar-reason">Reason (optional)</Label>
    <Textarea id="remove-avatar-reason" bind:value={removeAvatarReason} />
  </div>
  <Dialog.Footer>
    <Button variant="outline" onclick={close}>Cancel</Button>
    <Button variant="destructive" onclick={() => resolve(removeAvatarReason)}>Remove avatar</Button>
  </Dialog.Footer>
{/snippet}

{#if user}
  <SetNameDialog
    bind:open={setNameOpen}
    userId={user.id}
    currentName={user.name}
    onChanged={refresh}
  />
  <SetEmailDialog
    bind:open={setEmailOpen}
    userId={user.id}
    currentEmail={user.email}
    onChanged={refresh}
  />
  <SetPasswordDialog
    bind:open={setPasswordOpen}
    userId={user.id}
    userName={user.name}
    onChanged={refresh}
  />
{/if}

<Container>
  {#if !hasLoaded}
    <CardsSkeleton header label="Loading user..." />
  {:else}
    <LoadedContent>
      {#if !user || notFound}
        <EmptyState icon={UserX} title="User not found" description="No user found with this ID.">
          <Button variant="outline" href={resolve('admin/users')}>Back to users</Button>
        </EmptyState>
      {:else}
        <PageHeader title={user.name} subtitle={user.email}>
          <Button
            variant="outline"
            onclick={() => (setNameOpen = true)}
            disabled={!canEditCredentials}
            title={canEditCredentials ? undefined : 'Unavailable while the account is inactive'}
          >
            <UserPen />
            Rename
          </Button>
          <Button variant="outline" onclick={() => (setEmailOpen = true)}>
            <AtSign />
            Change email
          </Button>
          <Button
            variant="outline"
            onclick={() => (setPasswordOpen = true)}
            disabled={!canEditCredentials}
            title={canEditCredentials ? undefined : 'Unavailable while the account is inactive'}
          >
            <KeyRound />
            Set password
          </Button>
          <Button variant="outline" onclick={() => openRemoveAvatarDialog(user!)}>
            <ImageOff />
            Remove avatar
          </Button>
          <Button variant="outline" onclick={refresh} disabled={isFetching}>
            <RotateCcw class={isFetching ? 'animate-spin' : ''} />
            Refresh
          </Button>
        </PageHeader>

        <div class="flex w-full min-w-0 flex-col gap-6">
          <div class="flex flex-wrap items-center gap-2">
            {#each user.roles as role (role)}
              <Badge variant={PRIVILEGED_ROLES.includes(role) ? 'default' : 'secondary'}>
                {role}
              </Badge>
            {/each}
            {#if user.roles.length === 0}
              <Badge variant="outline">No roles</Badge>
            {/if}
            {#if user.createdByAutomationTokenId}
              <Badge variant="outline" href={resolve('admin/automation-tokens')}>
                <Bot />
                Created by automation token
              </Badge>
            {/if}
          </div>

          {#if user.deactivation}
            {@const deactivation = user.deactivation}
            <div
              class="border-destructive/40 bg-destructive/5 flex flex-wrap items-start gap-3 rounded-lg border p-4"
            >
              <TriangleAlert class="text-destructive size-5 shrink-0" />
              <div class="flex min-w-0 flex-col gap-1 text-sm">
                <span class="font-medium">
                  Deactivated {formatRelativeInstant(deactivation.deactivatedAt, clock.current)}
                  by
                  <a
                    class="underline"
                    href={resolve(`admin/users/${deactivation.deactivatedBy.id}`)}
                  >
                    {deactivation.deactivatedBy.name}
                  </a>
                </span>
                <span class="text-muted-foreground">
                  {#if deactivation.scheduledDeletionTime}
                    Scheduled for deletion {formatRelativeInstant(
                      deactivation.scheduledDeletionTime,
                      clock.current
                    )}
                    ({deactivation.scheduledDeletionTime.toLocaleString(intlLocale())}).
                  {:else}
                    No deletion is scheduled.
                  {/if}
                </span>
              </div>
            </div>
          {:else if user.activatedAt === null}
            <div
              class="border-warning/40 bg-warning/5 flex flex-wrap items-start gap-3 rounded-lg border p-4"
            >
              <TriangleAlert class="text-warning size-5 shrink-0" />
              <div class="flex min-w-0 flex-col gap-1 text-sm">
                <span class="font-medium">Not activated</span>
                <span class="text-muted-foreground">
                  Left unactivated when signups moved to activation codes. This user cannot sign in
                  until an admin activates the account.
                </span>
              </div>
            </div>
          {/if}

          <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {#each stats as stat (stat.label)}
              <div class="bg-card flex min-w-0 flex-col rounded-lg border p-4">
                <span class="text-muted-foreground text-sm">{stat.label}</span>
                <span class="truncate text-2xl font-bold" title={stat.value}>{stat.value}</span>
              </div>
            {/each}
          </div>

          <Card.Root>
            <Card.Header>
              <Card.Title>Account</Card.Title>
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
              </dl>
            </Card.Content>
          </Card.Root>

          <UserHubs hubs={user.hubs} />

          <UserApiTokens tokens={user.apiTokens} onChanged={refresh} />

          <UserHistory
            nameChanges={user.usersNameChanges}
            emailChanges={user.usersEmailChanges}
            passwordResets={user.passwordResets}
          />
        </div>
      {/if}
    </LoadedContent>
  {/if}
</Container>
