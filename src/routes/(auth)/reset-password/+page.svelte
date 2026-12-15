<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import KeyRound from '@lucide/svelte/icons/key-round';
  import {
    accountGetPendingPasswordReset,
    accountPasswordResetCheckCode,
    accountPasswordResetComplete,
  } from '#lib/api/index.js';
  import MailCodeDisplay from '#lib/components/auth/MailCodeDisplay.svelte';
  import MailCodeInput, {
    MAIL_CODE_LENGTH,
    formatMailCode,
  } from '#lib/components/auth/MailCodeInput.svelte';
  import { PasswordInput } from '@openshock/svelte-core/components/input';
  import { Button } from '@openshock/svelte-core/components/ui/button';
  import * as Card from '@openshock/svelte-core/components/ui/card';
  import { handleApiError } from '#lib/errorhandling/apiErrorHandling.js';
  import { validatePasswordMatch } from '@openshock/svelte-core/inputvalidation';
  import { registerBreadcrumbs } from '#lib/state/breadcrumbs-state.svelte.js';
  import {
    type MailFlowLink,
    forgetMailFlowLink,
    takeMailFlowLink,
  } from '#lib/utils/mail-flow-link.js';
  import { onMount } from 'svelte';
  import { toast } from 'svelte-sonner';
  import { m } from '#lib/paraglide/messages.js';

  registerBreadcrumbs(() => [{ label: m.auth_reset_breadcrumb() }]);

  // 'enter-code': this browser asked for a reset and waits for the mailed code.
  // 'elsewhere': opened from the mail's link in a browser that did not ask for the reset.
  // 'none': this browser asked for no reset. 'invalid': the code is wrong, used up or expired.
  // 'error': whether this browser asked for a reset could not be looked up.
  let status = $state<
    'loading' | 'enter-code' | 'elsewhere' | 'choose-password' | 'none' | 'invalid' | 'error'
  >('loading');

  // The link from the reset mail this tab was opened with, if any.
  let link = $state<MailFlowLink | null>(null);
  // Set once the user chose to reset here from a link: the reset is then named by the link, not this browser.
  let resetId: string | undefined;

  let code = $state('');
  let codeError = $state<string | null>(null);
  let busy = $state(false);

  let password = $state('');
  let passwordValid = $state(false);
  let passwordConfirm = $state('');
  let passwordConfirmValid = $derived(validatePasswordMatch(passwordConfirm, password));
  let canSubmit = $derived(passwordValid && (passwordConfirmValid?.valid ?? false) && !busy);

  async function load() {
    let heldId: string | null = null;
    try {
      heldId = (await accountGetPendingPasswordReset()).id;
    } catch (error) {
      let notFound = false;
      await handleApiError(error, {
        'PasswordReset.NotFound': () => {
          notFound = true;
        },
      });
      if (!notFound) {
        status = 'error';
        return;
      }
    }

    if (link === null) {
      status = heldId !== null ? 'enter-code' : 'none';
    } else if (heldId === link.id) {
      // The browser that asked for the reset goes straight on, and is left at the filled-in code if that fails.
      code = link.code.replace('-', '');
      status = 'enter-code';
      await checkCode();
    } else {
      status = 'elsewhere';
    }
  }

  async function retry() {
    status = 'loading';
    await load();
  }

  function giveUp(next: 'none' | 'invalid') {
    forgetMailFlowLink('reset-password');
    link = null;
    status = next;
  }

  async function checkCode() {
    if (code.length !== MAIL_CODE_LENGTH || busy) return;
    busy = true;
    codeError = null;
    try {
      await accountPasswordResetCheckCode({ body: { id: resetId, code: formatMailCode(code) } });
      status = 'choose-password';
    } catch (error) {
      await handleApiError(error, {
        'PasswordReset.CodeInvalid': () => {
          // A code typed in can be typed again; one from the link cannot be put right.
          if (link === null) {
            code = '';
            codeError = m.auth_reset_code_invalid();
          } else {
            giveUp('invalid');
          }
        },
        'PasswordReset.NotFound': () => giveUp('none'),
      });
    } finally {
      busy = false;
    }
  }

  // The opt-in for a browser that did not ask: the link names the reset, and reading the mail is what proves the account.
  async function resetHere() {
    if (link === null) return;
    resetId = link.id;
    code = link.code.replace('-', '');
    await checkCode();
  }

  async function submitReset(e: SubmitEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    busy = true;

    try {
      await accountPasswordResetComplete({
        body: { id: resetId, code: formatMailCode(code), password },
      });
      forgetMailFlowLink('reset-password');
      toast.success(m.auth_reset_toast_success());
      await goto(resolve('login'));
    } catch (error) {
      await handleApiError(error, {
        'PasswordReset.CodeInvalid': () => giveUp('invalid'),
        'PasswordReset.NotFound': () => giveUp('none'),
      });
    } finally {
      busy = false;
    }
  }

  onMount(() => {
    link = takeMailFlowLink('reset-password');
    void load();
  });
</script>

<Card.Root>
  <Card.Header class="text-center">
    <Card.Title class="text-xl"><h1>{m.auth_reset_title()}</h1></Card.Title>
    <Card.Description>
      {#if status === 'loading'}
        {m.auth_reset_checking()}
      {:else if status === 'enter-code'}
        {m.auth_reset_enter_code()}
      {:else if status === 'elsewhere'}
        {m.auth_reset_elsewhere()}
      {:else if status === 'choose-password'}
        {m.auth_reset_choose_password()}
      {:else if status === 'invalid'}
        {m.auth_reset_invalid()}
      {:else if status === 'error'}
        {m.auth_reset_load_failed()}
      {:else}
        {m.auth_reset_none()}
      {/if}
    </Card.Description>
  </Card.Header>
  <Card.Content>
    {#if status === 'enter-code'}
      <form
        class="flex flex-col items-center gap-4"
        onsubmit={(e) => {
          e.preventDefault();
          void checkCode();
        }}
      >
        <MailCodeInput
          bind:value={code}
          label={m.auth_reset_code_label()}
          invalid={codeError !== null}
          disabled={busy}
          onComplete={() => void checkCode()}
        />
        {#if codeError}
          <p class="text-destructive text-center text-sm" role="alert">{codeError}</p>
        {:else}
          <p class="text-muted-foreground text-center text-sm">{m.auth_reset_code_hint()}</p>
        {/if}
        <Button type="submit" class="w-full" disabled={code.length !== MAIL_CODE_LENGTH || busy}>
          {m.auth_reset_continue()}
        </Button>
      </form>
    {:else if status === 'elsewhere' && link !== null}
      <div class="flex flex-col gap-4">
        <MailCodeDisplay code={link.code} />
        <p class="text-muted-foreground text-center text-sm">{m.auth_reset_elsewhere_hint()}</p>
        <Button variant="outline" class="w-full" disabled={busy} onclick={() => void resetHere()}>
          {m.auth_reset_here()}
        </Button>
      </div>
    {:else if status === 'choose-password'}
      <form class="flex flex-col gap-4" onsubmit={submitReset}>
        <PasswordInput
          label={m.auth_reset_password_label()}
          placeholder={m.auth_reset_password_placeholder()}
          autocomplete="new-password"
          bind:value={password}
          bind:valid={passwordValid}
          Icon={KeyRound}
          validate
          showStrengthMeter
        />

        <PasswordInput
          label={m.auth_reset_confirm_label()}
          placeholder={m.auth_reset_confirm_placeholder()}
          autocomplete="new-password"
          bind:value={passwordConfirm}
          Icon={KeyRound}
          validate={passwordConfirmValid}
        />

        <Button type="submit" disabled={!canSubmit}>{m.auth_reset_submit()}</Button>
      </form>
    {:else if status === 'error'}
      <Button class="w-full" onclick={() => void retry()}>{m.auth_reset_retry()}</Button>
    {:else if status === 'none' || status === 'invalid'}
      <Button class="w-full" href={resolve('forgot-password')}>{m.auth_reset_request_new()}</Button>
    {/if}
  </Card.Content>
</Card.Root>
