<script lang="ts">
  import { page } from '$app/state';
  import { VerifyEmailChange } from '#lib/api/next/account.js';
  import { Container } from '@openshock/svelte-core/components';
  import * as Card from '@openshock/svelte-core/components/ui/card';
  import { handleApiError } from '#lib/errorhandling/apiErrorHandling.js';
  import { registerBreadcrumbs } from '#lib/state/breadcrumbs-state.svelte.js';
  import { onMount } from 'svelte';
  import { toast } from 'svelte-sonner';
  import { m } from '#lib/paraglide/messages.js';

  registerBreadcrumbs(() => [{ label: m.auth_verify_breadcrumb() }]);

  // This page sits in the signed-in part of the app on purpose: the API only accepts the link from a session
  // of the account that asked for the change, and the layout sends an anonymous visitor through login first.
  let token = page.url.searchParams.get('token');

  let status = $state<'verifying' | 'success' | 'failed' | 'missing' | 'in-use'>(
    token ? 'verifying' : 'missing'
  );

  onMount(() => {
    if (!token) return;
    VerifyEmailChange(token)
      .then((result) => {
        switch (result) {
          case 'verified':
            status = 'success';
            toast.success(m.auth_verify_toast_success());
            break;
          case 'in-use':
            status = 'in-use';
            break;
          case 'invalid':
            status = 'failed';
            break;
        }
      })
      .catch(async (e: unknown) => {
        status = 'failed';
        await handleApiError(e);
      });
  });
</script>

<Container class="items-center-safe justify-center-safe">
  <Card.Root class="w-full max-w-sm">
    <Card.Header class="text-center">
      <Card.Title class="text-xl"><h1>{m.auth_verify_title()}</h1></Card.Title>
      <Card.Description>
        {#if status === 'verifying'}
          {m.auth_verify_verifying()}
        {:else if status === 'success'}
          {m.auth_verify_success()}
        {:else if status === 'in-use'}
          {m.auth_verify_in_use()}
        {:else if status === 'failed'}
          {m.auth_verify_failed()}
        {:else}
          {m.auth_verify_missing_token()}
        {/if}
      </Card.Description>
    </Card.Header>
  </Card.Root>
</Container>
