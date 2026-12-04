<script lang="ts">
  import { accountGetPendingActivation, accountLoginV2 } from '#lib/api/index.js';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { Button } from '@openshock/svelte-core/components/ui/button';
  import * as Card from '@openshock/svelte-core/components/ui/card';
  import {
    FieldGroup,
    Field,
    FieldDescription,
    FieldSeparator,
  } from '@openshock/svelte-core/components/ui/field';
  import { TextInput, PasswordInput } from '@openshock/svelte-core/components/input';
  import type { ValidationResult } from '@openshock/svelte-core/types';
  import Turnstile from '#lib/components/Turnstile.svelte';
  import { describeProblem, handleApiError } from '#lib/errorhandling/apiErrorHandling.js';
  import { fieldErrors } from '#lib/errorhandling/ValidationProblemDetails.js';
  import OauthButtons from '#lib/components/auth/oauth-buttons.svelte';
  import { gotoQueryRedirectOrFallback, consumeSearchParam } from '#lib/utils/url.js';
  import { registerBreadcrumbs } from '#lib/state/breadcrumbs-state.svelte.js';
  import { backendMetadata } from '#lib/state/backend-metadata-state.svelte.js';
  import { userState } from '#lib/state/user-state.svelte.js';
  import { Skeleton } from '@openshock/svelte-core/components/ui/skeleton';
  import { getOAuthErrorMessage } from '#lib/auth/oauth-errors.js';
  import { MailX, KeyRound } from '@lucide/svelte';
  import { m } from '#lib/paraglide/messages.js';
  import { ParaglideMessage } from '@inlang/paraglide-js-svelte';

  registerBreadcrumbs(() => [{ label: m.auth_login_breadcrumb() }]);

  let oauthError = $state<string>();

  // Set when a login hits an unactivated account that this browser can't complete a signup for.
  // These are accounts left unactivated by the move to activation codes; only an admin can activate them.
  let notActivated = $state(false);
  // Set when a password login hits an account that was created through OAuth and has no password.
  let oauthOnly = $state(false);

  consumeSearchParam('error', (code) => {
    if (code === 'accountNotActivated') {
      notActivated = true;
      return;
    }
    oauthError = code;
  });

  // The password is the one an unfinished signup was started with.
  // The API has let this browser enter that signup's code and mailed a new one, so continue there.
  // Without a signup to continue, the account is one only an admin can activate.
  // Any other failure leaves that unknown, so it is only reported and signing in again retries.
  async function resumeSignup() {
    try {
      await accountGetPendingActivation();
    } catch (error) {
      await handleApiError(error, {
        'Account.Activation.NotFound': () => {
          notActivated = true;
        },
      });
      return;
    }
    await goto(resolve('activate'));
  }

  let usernameOrEmail = $state('');
  let password = $state('');
  let turnstileResponse = $state<string | null>(null);
  let turnstile = $state<Turnstile>();

  let usernameError = $state<ValidationResult | null>(null);
  let passwordError = $state<ValidationResult | null>(null);

  async function handleSubmission(e: SubmitEvent) {
    e.preventDefault();

    if (!usernameOrEmail || !password || !turnstileResponse) {
      return;
    }

    // A new attempt may be for a different account; only re-show the notice if this one is unactivated too.
    notActivated = false;
    oauthOnly = false;
    usernameError = null;
    passwordError = null;

    try {
      const account = await accountLoginV2({
        body: { usernameOrEmail, password, turnstileResponse },
      });

      userState.setSelf({
        id: account.accountId,
        name: account.accountName,
        avatar: account.profileImage,
        email: account.accountEmail,
        roles: account.accountRoles,
        hasPassword: true,
      });

      await gotoQueryRedirectOrFallback('home');
    } catch (error) {
      turnstile?.reset();
      let pendingSignup = false;
      await handleApiError(error, {
        'Account.AccountNotActivated': () => {
          pendingSignup = true;
        },
        'Account.OAuthOnly': () => {
          oauthOnly = true;
        },
        'Login.InvalidCredentials': (problem) => {
          passwordError = { valid: false, message: describeProblem(problem).title };
        },
        'Validation.Error': (problem) => {
          ({ UsernameOrEmail: usernameError, Password: passwordError } = fieldErrors(problem, [
            'UsernameOrEmail',
            'Password',
          ]));
          // Only count as handled if a field error was surfaced; otherwise the generic toast shows.
          return usernameError !== null || passwordError !== null;
        },
      });
      if (pendingSignup) await resumeSignup();
    }
  }

  let providers = $derived(backendMetadata.state?.oAuthProviders ?? []);
  let anyOAuthProviders = $derived(providers.length > 0);

  // Without a mail provider the reset link can never be delivered, so don't offer the flow.
  let mailEnabled = $derived(backendMetadata.state?.isMailEnabled ?? true);

  let canSubmit = $derived(
    usernameOrEmail.length > 0 && password.length > 0 && turnstileResponse != null
  );
</script>

<Card.Root>
  <Card.Header class="text-center">
    <Card.Title class="text-xl"><h1>{m.auth_login_title()}</h1></Card.Title>
    <Card.Description>
      {#if backendMetadata.state === null}
        {m.auth_login_loading_methods()}
      {:else if anyOAuthProviders}
        {m.auth_login_choose_method()}
      {:else}
        {m.auth_login_with_account()}
      {/if}
    </Card.Description>
  </Card.Header>
  <Card.Content>
    {#if notActivated}
      <div
        class="bg-muted text-foreground mb-4 flex items-start gap-3 rounded-md border p-3 text-sm"
        role="alert"
      >
        <MailX class="mt-0.5 size-4 shrink-0" />
        <p>{m.auth_login_not_activated()}</p>
      </div>
    {/if}
    {#if oauthOnly}
      <div
        class="bg-muted text-foreground mb-4 flex items-start gap-3 rounded-md border p-3 text-sm"
        role="alert"
      >
        <KeyRound class="mt-0.5 size-4 shrink-0" />
        <p>
          {anyOAuthProviders ? m.auth_login_oauth_only_with_buttons() : m.auth_login_oauth_only()}
        </p>
      </div>
    {/if}
    {#if oauthError}
      <p class="text-destructive mb-4 text-center text-sm" role="alert">
        {getOAuthErrorMessage(oauthError)}
      </p>
    {/if}
    <FieldGroup>
      {#if backendMetadata.state === null}
        <Skeleton class="h-9 w-full" />
        <Skeleton class="h-1 w-full" />
        <Skeleton class="h-9 w-full" />
        <Skeleton class="h-9 w-full" />
        <Skeleton class="h-16 w-full" />
        <Skeleton class="h-9 w-full" />
      {:else}
        {#if anyOAuthProviders}
          <OauthButtons {providers} />
          <FieldSeparator class="*:data-[slot=field-separator-content]:bg-card">
            {m.auth_login_or_continue_with()}
          </FieldSeparator>
        {/if}
        <form onsubmit={handleSubmission}>
          <div>
            <div class="my-1 flex flex-col gap-1">
              <TextInput
                label={m.auth_login_username_label()}
                autocomplete="username"
                bind:value={usernameOrEmail}
                validationResult={usernameError}
              />

              <PasswordInput
                label={m.auth_login_password_label()}
                autocomplete="current-password"
                bind:value={password}
                validate={passwordError}
                forgotHref={mailEnabled ? resolve('forgot-password') : undefined}
              />

              <Turnstile
                bind:this={turnstile}
                action="signin"
                onResponse={(response) => (turnstileResponse = response)}
              />
            </div>
            <Field class="mt-5">
              <Button type="submit" disabled={!canSubmit}>{m.auth_login_submit()}</Button>
              <FieldDescription class="text-center">
                <ParaglideMessage message={m.auth_login_signup_prompt}>
                  {#snippet signup({ children })}
                    <a href={resolve('signup')}>{@render children?.()}</a>
                  {/snippet}
                </ParaglideMessage>
              </FieldDescription>
            </Field>
          </div>
        </form>
      {/if}
    </FieldGroup>
  </Card.Content>
</Card.Root>
<FieldDescription class="px-6 text-center">
  <ParaglideMessage message={m.auth_login_legal}>
    {#snippet tos({ children })}
      <a href="https://openshock.org/tos" target="_blank" rel="noopener">{@render children?.()}</a>
    {/snippet}
    {#snippet privacy({ children })}
      <a href="https://openshock.org/privacy" target="_blank" rel="noopener">
        {@render children?.()}
      </a>
    {/snippet}
  </ParaglideMessage>
</FieldDescription>
