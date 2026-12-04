<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { authenticatedAccountEmailVerify } from '#lib/api/index.js';
  import { Container } from '@openshock/svelte-core/components';
  import { Button } from '@openshock/svelte-core/components/ui/button';
  import * as Card from '@openshock/svelte-core/components/ui/card';
  import { handleApiError } from '#lib/errorhandling/apiErrorHandling.js';
  import { registerBreadcrumbs } from '#lib/state/breadcrumbs-state.svelte.js';
  import { userState } from '#lib/state/user-state.svelte.js';
  import { CircleCheck, CircleX, LoaderCircle, TriangleAlert } from '@lucide/svelte';
  import { onMount } from 'svelte';
  import { toast } from 'svelte-sonner';
  import { m } from '#lib/paraglide/messages.js';
  import { ParaglideMessage } from '@inlang/paraglide-js-svelte';

  registerBreadcrumbs(() => [{ label: m.auth_verify_breadcrumb() }]);

  // This page sits in the signed-in part of the app on purpose: the API only accepts the link from a session
  // of the account that asked for the change, and the layout sends an anonymous visitor through login first.
  let token = page.url.searchParams.get('token');

  let status = $state<'verifying' | 'success' | 'failed' | 'missing' | 'in-use'>(
    token ? 'verifying' : 'missing'
  );

  // The verify response carries no account data, so the new address is read back from the refreshed self.
  let newEmail = $state<string | null>(null);

  onMount(() => {
    if (!token) return;
    authenticatedAccountEmailVerify({ query: { token } })
      .then(async () => {
        status = 'success';
        toast.success(m.auth_verify_toast_success());
        if (await userState.refreshSelf()) newEmail = userState.self?.email ?? null;
      })
      .catch(async (e: unknown) => {
        status = 'failed';
        await handleApiError(e, {
          'Account.Email.VerifyNotFound': () => true,
          'Account.Email.AlreadyInUse': () => {
            status = 'in-use';
          },
        });
      });
  });
</script>

<Container class="items-center-safe justify-center-safe">
  <Card.Root class="w-full max-w-sm">
    <Card.Header class="flex flex-col items-center gap-3 text-center">
      {#if status === 'verifying'}
        <div class="bg-muted flex size-14 items-center justify-center rounded-full">
          <LoaderCircle class="text-muted-foreground size-7 animate-spin" />
        </div>
      {:else if status === 'success'}
        <div class="bg-success/10 flex size-14 items-center justify-center rounded-full">
          <CircleCheck class="text-success size-7" />
        </div>
      {:else if status === 'failed'}
        <div class="bg-destructive/10 flex size-14 items-center justify-center rounded-full">
          <CircleX class="text-destructive size-7" />
        </div>
      {:else}
        <div class="bg-warning/10 flex size-14 items-center justify-center rounded-full">
          <TriangleAlert class="text-warning size-7" />
        </div>
      {/if}

      <Card.Title class="text-xl">
        <h1>
          {#if status === 'verifying'}
            {m.auth_verify_title()}
          {:else if status === 'success'}
            {m.auth_verify_success()}
          {:else if status === 'in-use'}
            {m.auth_verify_in_use()}
          {:else if status === 'failed'}
            {m.auth_verify_failed()}
          {:else}
            {m.auth_verify_missing_token()}
          {/if}
        </h1>
      </Card.Title>
      <Card.Description>
        {#if status === 'verifying'}
          {m.auth_verify_verifying()}
        {:else if status === 'success'}
          {#if newEmail}
            <ParaglideMessage message={m.auth_verify_success_email} inputs={{ email: newEmail }}>
              {#snippet address({ children })}
                <span class="text-foreground font-medium break-all">{@render children?.()}</span>
              {/snippet}
            </ParaglideMessage>
          {/if}
        {:else if status === 'in-use'}
          {m.auth_verify_in_use_hint()}
        {:else if status === 'failed'}
          {m.auth_verify_failed_hint()}
        {:else}
          {m.auth_verify_missing_token_hint()}
        {/if}
      </Card.Description>
    </Card.Header>
    {#if status !== 'verifying'}
      <Card.Content>
        {#if status === 'missing'}
          <Button class="w-full" href={resolve('home')}>{m.auth_verify_go_home()}</Button>
        {:else}
          <Button class="w-full" href={resolve('settings/account')}>
            {m.auth_verify_go_to_settings()}
          </Button>
        {/if}
      </Card.Content>
    {/if}
  </Card.Root>
</Container>
