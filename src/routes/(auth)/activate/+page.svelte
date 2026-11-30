<script lang="ts">
  import { browser } from '$app/env';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { ActivateAccount, type ActivateAccountResult } from '#lib/api/next/account.js';
  import OauthButtons from '#lib/components/auth/oauth-buttons.svelte';
  import { PasswordInput } from '@openshock/svelte-core/components/input';
  import { Button } from '@openshock/svelte-core/components/ui/button';
  import * as Card from '@openshock/svelte-core/components/ui/card';
  import { handleApiError } from '#lib/errorhandling/apiErrorHandling.js';
  import { registerBreadcrumbs } from '#lib/state/breadcrumbs-state.svelte.js';
  import { onMount } from 'svelte';
  import { toast } from 'svelte-sonner';
  import { m } from '#lib/paraglide/messages.js';

  registerBreadcrumbs(() => [{ label: m.auth_activate_breadcrumb() }]);

  let token = browser ? page.url.searchParams.get('token') : null;

  let status = $state<'activating' | 'success' | 'failed' | 'missing' | 'credential'>(
    token ? 'activating' : 'missing'
  );

  // Set while status is 'credential': the link is valid, but this isn't the browser that signed up, so the
  // API wants the account's password or a sign-in with its linked provider before it activates anything.
  let hasPassword = $state(false);
  let oauthProviders = $state<string[]>([]);
  let passwordInvalid = $state(false);
  let password = $state('');
  let submitting = $state(false);

  function apply(result: ActivateAccountResult) {
    switch (result.status) {
      case 'activated':
        status = 'success';
        toast.success(m.auth_activate_toast_success());
        break;
      case 'invalid':
        status = 'failed';
        break;
      case 'credential-required':
        hasPassword = result.hasPassword;
        oauthProviders = result.oauthProviders;
        passwordInvalid = result.passwordInvalid;
        // Nothing the visitor could present: treat it like a dead link.
        status = result.hasPassword || result.oauthProviders.length > 0 ? 'credential' : 'failed';
        break;
    }
  }

  async function activate(withPassword?: string) {
    if (!token) return;
    try {
      apply(await ActivateAccount(token, withPassword));
    } catch (e: unknown) {
      status = 'failed';
      await handleApiError(e);
    }
  }

  async function submitPassword(event: SubmitEvent) {
    event.preventDefault();
    if (!password || submitting) return;
    submitting = true;
    try {
      await activate(password);
    } finally {
      submitting = false;
    }
  }

  onMount(() => {
    void activate();
  });
</script>

<Card.Root>
  <Card.Header class="text-center">
    <Card.Title class="text-xl"><h1>{m.auth_activate_title()}</h1></Card.Title>
    <Card.Description>
      {#if status === 'activating'}
        {m.auth_activate_activating()}
      {:else if status === 'success'}
        {m.auth_activate_success()}
      {:else if status === 'credential'}
        {m.auth_activate_credential_required()}
      {:else if status === 'failed'}
        {m.auth_activate_failed()}
      {:else}
        {m.auth_activate_missing_token()}
      {/if}
    </Card.Description>
  </Card.Header>
  {#if status === 'success'}
    <Card.Content>
      <Button class="w-full" href={resolve('login')}>{m.auth_activate_continue()}</Button>
    </Card.Content>
  {:else if status === 'credential'}
    <Card.Content class="flex flex-col gap-4">
      {#if oauthProviders.length > 0}
        <p class="text-muted-foreground text-sm">{m.auth_activate_credential_oauth()}</p>
        <!-- Carries the token through the provider sign-in; coming back with the linked identity activates. -->
        <OauthButtons providers={oauthProviders} activationToken={token ?? undefined} />
      {/if}
      {#if hasPassword}
        <form class="flex flex-col gap-3" onsubmit={submitPassword}>
          <p class="text-muted-foreground text-sm">{m.auth_activate_credential_password()}</p>
          <PasswordInput
            label={m.auth_login_password_label()}
            autocomplete="current-password"
            bind:value={password}
          />
          {#if passwordInvalid}
            <p class="text-destructive text-sm" role="alert">
              {m.auth_activate_password_invalid()}
            </p>
          {/if}
          <Button type="submit" class="w-full" disabled={!password || submitting}
            >{m.auth_activate_submit()}</Button
          >
        </form>
      {/if}
      <p class="text-muted-foreground text-center text-xs">
        {m.auth_activate_credential_not_yours()}
      </p>
    </Card.Content>
  {/if}
</Card.Root>
