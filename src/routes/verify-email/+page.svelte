<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import {
    type PendingEmailChangeResponse,
    authenticatedAccountEmailVerify,
    authenticatedAccountGetPendingEmailChange,
  } from '#lib/api/index.js';
  import MailCodeDisplay from '#lib/components/auth/MailCodeDisplay.svelte';
  import MailCodeInput, {
    MAIL_CODE_LENGTH,
    formatMailCode,
  } from '#lib/components/auth/MailCodeInput.svelte';
  import { Container } from '@openshock/svelte-core/components';
  import { Button } from '@openshock/svelte-core/components/ui/button';
  import * as Card from '@openshock/svelte-core/components/ui/card';
  import { handleApiError } from '#lib/errorhandling/apiErrorHandling.js';
  import { authState } from '#lib/state/auth-state.svelte.js';
  import { registerBreadcrumbs } from '#lib/state/breadcrumbs-state.svelte.js';
  import { userState } from '#lib/state/user-state.svelte.js';
  import {
    type MailFlowLink,
    forgetMailFlowLink,
    takeMailFlowLink,
  } from '#lib/utils/mail-flow-link.js';
  import { REDIRECT_QUERY_PARAM } from '#lib/utils/url.js';
  import { CircleCheck, CircleX, LoaderCircle, Mail, TriangleAlert } from '@lucide/svelte';
  import { onMount } from 'svelte';
  import { toast } from 'svelte-sonner';
  import { m } from '#lib/paraglide/messages.js';
  import { ParaglideMessage } from '@inlang/paraglide-js-svelte';

  registerBreadcrumbs(() => [{ label: m.auth_verify_breadcrumb() }]);

  // Outside the signed-in part of the app on purpose: the link may be opened in a browser that is not signed in,
  // which is shown the code instead of being sent through login first.
  // The API only takes the code from a session of the account that asked for the change.
  // 'enter-code': signed in with a change waiting, and no link to take the code from.
  // 'confirm-here': opened from the link, signed in to the account, but not in the browser that asked.
  // 'sign-in': opened from the link in a browser that is not signed in.
  // 'missing': no change waiting. 'failed': the code is wrong, used up, or for a change that is gone.
  let status = $state<
    | 'loading'
    | 'verifying'
    | 'enter-code'
    | 'confirm-here'
    | 'sign-in'
    | 'success'
    | 'failed'
    | 'in-use'
    | 'missing'
    | 'error'
  >('loading');

  // The link from the verification mail this tab was opened with, if any.
  let link = $state<MailFlowLink | null>(null);
  let pending = $state<PendingEmailChangeResponse | null>(null);

  let code = $state('');
  let codeError = $state<string | null>(null);

  // The verify response carries no account data, so the new address is read back from the refreshed self.
  let newEmail = $state<string | null>(null);

  function giveUp(next: 'failed' | 'in-use' | 'missing') {
    forgetMailFlowLink('verify-email');
    link = null;
    status = next;
  }

  async function load() {
    if (!authState.isAuthenticated) {
      status = link !== null ? 'sign-in' : 'missing';
      return;
    }

    try {
      pending = await authenticatedAccountGetPendingEmailChange();
    } catch (error) {
      let none = false;
      await handleApiError(error, {
        'Account.Email.VerifyNotFound': () => {
          none = true;
        },
      });
      if (!none) {
        status = 'error';
        return;
      }
      pending = null;
    }

    if (pending === null) {
      // A link with no change waiting is for one that is used, expired, replaced, or another account's.
      giveUp(link !== null ? 'failed' : 'missing');
    } else if (link === null) {
      status = 'enter-code';
    } else if (link.id !== pending.id) {
      giveUp('failed');
    } else {
      code = link.code.replace('-', '');
      // The browser that asked confirms right away; any other session of the account confirms with a click.
      if (pending.requestedInThisBrowser) await verify();
      else status = 'confirm-here';
    }
  }

  async function retry() {
    status = 'loading';
    await load();
  }

  async function verify() {
    if (pending === null || code.length !== MAIL_CODE_LENGTH || status === 'verifying') return;
    const typed = link === null;
    status = 'verifying';
    codeError = null;

    try {
      await authenticatedAccountEmailVerify({
        body: { id: pending.id, code: formatMailCode(code) },
      });
      forgetMailFlowLink('verify-email');
      link = null;
      status = 'success';
      toast.success(m.auth_verify_toast_success());
      if (await userState.refreshSelf()) newEmail = userState.self?.email ?? null;
    } catch (error) {
      let next: 'enter-code' | 'failed' | 'in-use' | null = null;
      await handleApiError(error, {
        'Account.Email.CodeInvalid': () => {
          // A code typed in can be typed again; one from the link cannot be put right.
          next = typed ? 'enter-code' : 'failed';
          code = '';
          codeError = typed ? m.auth_verify_code_invalid() : null;
        },
        'Account.Email.VerifyNotFound': () => {
          next = 'failed';
        },
        'Account.Email.AlreadyInUse': () => {
          next = 'in-use';
        },
      });
      if (next === null) {
        // Nothing was decided, so the same step can be tried again.
        status = typed ? 'enter-code' : 'confirm-here';
      } else if (next === 'enter-code') {
        status = next;
      } else {
        giveUp(next);
      }
    }
  }

  function signIn() {
    // The link is kept for this tab, so the page picks it up again once signed in.
    const redirectTo = encodeURIComponent(resolve('verify-email'));
    void goto(resolve(`login?${REDIRECT_QUERY_PARAM}=${redirectTo}`));
  }

  onMount(() => {
    link = takeMailFlowLink('verify-email');
    void load();
  });
</script>

<Container class="items-center-safe justify-center-safe">
  <Card.Root class="w-full max-w-sm">
    <Card.Header class="flex flex-col items-center gap-3 text-center">
      {#if status === 'loading' || status === 'verifying'}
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
      {:else if status === 'enter-code' || status === 'confirm-here' || status === 'sign-in'}
        <div class="bg-muted flex size-14 items-center justify-center rounded-full">
          <Mail class="text-muted-foreground size-7" />
        </div>
      {:else}
        <div class="bg-warning/10 flex size-14 items-center justify-center rounded-full">
          <TriangleAlert class="text-warning size-7" />
        </div>
      {/if}

      <Card.Title class="text-xl">
        <h1>
          {#if status === 'success'}
            {m.auth_verify_success()}
          {:else if status === 'in-use'}
            {m.auth_verify_in_use()}
          {:else if status === 'failed'}
            {m.auth_verify_failed()}
          {:else if status === 'missing'}
            {m.auth_verify_missing()}
          {:else}
            {m.auth_verify_title()}
          {/if}
        </h1>
      </Card.Title>
      <Card.Description>
        {#if status === 'loading'}
          {m.auth_verify_loading()}
        {:else if status === 'verifying'}
          {m.auth_verify_verifying()}
        {:else if status === 'enter-code' && pending}
          <ParaglideMessage message={m.auth_verify_enter_code} inputs={{ email: pending.newEmail }}>
            {#snippet address({ children })}
              <span class="text-foreground font-medium break-all">{@render children?.()}</span>
            {/snippet}
          </ParaglideMessage>
        {:else if status === 'confirm-here'}
          {m.auth_verify_confirm_here_prompt()}
        {:else if status === 'sign-in'}
          {m.auth_verify_sign_in_prompt()}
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
        {:else if status === 'error'}
          {m.auth_verify_load_failed()}
        {:else if status === 'missing'}
          {m.auth_verify_missing_hint()}
        {/if}
      </Card.Description>
    </Card.Header>
    {#if status === 'enter-code'}
      <Card.Content>
        <form
          class="flex flex-col items-center gap-4"
          onsubmit={(e) => {
            e.preventDefault();
            void verify();
          }}
        >
          <MailCodeInput
            bind:value={code}
            label={m.auth_verify_code_label()}
            invalid={codeError !== null}
            onComplete={() => void verify()}
          />
          {#if codeError}
            <p class="text-destructive text-center text-sm" role="alert">{codeError}</p>
          {/if}
          <Button type="submit" class="w-full" disabled={code.length !== MAIL_CODE_LENGTH}>
            {m.auth_verify_submit()}
          </Button>
        </form>
      </Card.Content>
    {:else if (status === 'confirm-here' || status === 'sign-in') && link !== null}
      <Card.Content class="flex flex-col gap-4">
        <MailCodeDisplay code={link.code} />
        {#if status === 'confirm-here'}
          <Button class="w-full" onclick={() => void verify()}>
            {m.auth_verify_confirm_here()}
          </Button>
        {:else}
          <Button variant="outline" class="w-full" onclick={signIn}>
            {m.auth_verify_sign_in()}
          </Button>
        {/if}
      </Card.Content>
    {:else if status === 'error'}
      <Card.Content>
        <Button class="w-full" onclick={() => void retry()}>{m.auth_verify_retry()}</Button>
      </Card.Content>
    {:else if status !== 'loading' && status !== 'verifying'}
      <Card.Content>
        {#if authState.isAuthenticated}
          <Button class="w-full" href={resolve('settings/account')}>
            {m.auth_verify_go_to_settings()}
          </Button>
        {:else}
          <Button class="w-full" href={resolve('home')}>{m.auth_verify_go_home()}</Button>
        {/if}
      </Card.Content>
    {/if}
  </Card.Root>
</Container>
