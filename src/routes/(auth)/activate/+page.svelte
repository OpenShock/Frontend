<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import {
    type PendingActivationResponse,
    accountActivate,
    accountGetPendingActivation,
    accountResendActivation,
  } from '#lib/api/index.js';
  import { Button } from '@openshock/svelte-core/components/ui/button';
  import * as Card from '@openshock/svelte-core/components/ui/card';
  import * as InputOTP from '@openshock/svelte-core/components/ui/input-otp';
  import { handleApiError } from '#lib/errorhandling/apiErrorHandling.js';
  import { registerBreadcrumbs } from '#lib/state/breadcrumbs-state.svelte.js';
  import { REGEXP_ONLY_DIGITS_AND_CHARS } from 'bits-ui';
  import { onMount } from 'svelte';
  import { toast } from 'svelte-sonner';
  import { m } from '#lib/paraglide/messages.js';
  import { ParaglideMessage } from '@inlang/paraglide-js-svelte';

  registerBreadcrumbs(() => [{ label: m.auth_activate_breadcrumb() }]);

  // Two groups of four letters and digits, mailed as `ABCD-1234`.
  // The API ignores case and the dash, so only the eight characters are kept here.
  const GROUP_LENGTH = 4;
  const CODE_LENGTH = GROUP_LENGTH * 2;

  // 'none': this browser holds no signup. 'gone': the email or username was taken while it waited.
  // 'error': the signup could not be looked up, so whether it exists is unknown.
  let status = $state<'loading' | 'ready' | 'none' | 'gone' | 'error'>('loading');
  let pending = $state<PendingActivationResponse | null>(null);

  let code = $state('');
  let codeError = $state<string | null>(null);
  let submitting = $state(false);
  let resending = $state(false);

  let now = $state(Date.now());
  let resendWaitMs = $derived(
    pending ? Math.max(0, pending.resendAvailableAt.epochMilliseconds - now) : 0
  );

  function formatWait(ms: number): string {
    const seconds = Math.ceil(ms / 1000);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  }

  async function load() {
    try {
      pending = await accountGetPendingActivation();
      status = 'ready';
    } catch (error) {
      let notFound = false;
      await handleApiError(error, {
        'Account.Activation.NotFound': () => {
          notFound = true;
        },
      });
      if (notFound) {
        pending = null;
        status = 'none';
      } else if (pending === null) {
        status = 'error';
      }
      // A failed refresh keeps the signup on screen: nothing says it is gone.
    }
  }

  async function retry() {
    status = 'loading';
    await load();
  }

  async function submit() {
    if (code.length !== CODE_LENGTH || submitting) return;
    submitting = true;
    codeError = null;
    try {
      await accountActivate({
        body: { code: `${code.slice(0, GROUP_LENGTH)}-${code.slice(GROUP_LENGTH)}` },
      });
      toast.success(m.auth_activate_toast_success());
      // Activating creates the account but does not sign in.
      await goto(resolve('login'));
    } catch (error) {
      code = '';
      await handleApiError(error, {
        'Account.Activation.CodeInvalid': (problem) => {
          const remaining = (problem as { attemptsRemaining?: unknown }).attemptsRemaining;
          codeError =
            typeof remaining === 'number'
              ? m.auth_activate_code_invalid({ count: remaining })
              : m.problem_account_activation_code_invalid_title();
        },
        'Account.Activation.CodeExpired': () => {
          codeError = m.auth_activate_code_expired();
        },
        'Account.Activation.NotFound': () => {
          status = 'none';
        },
        'Signup.UsernameOrEmailExists': () => {
          status = 'gone';
        },
      });
    } finally {
      submitting = false;
    }
  }

  async function resend() {
    if (resending) return;
    resending = true;
    try {
      await accountResendActivation();
      toast.success(m.auth_activate_resend_sent());
      code = '';
      codeError = null;
    } catch (error) {
      await handleApiError(error, {
        'Account.Activation.ResendUnavailable': () => {
          status = 'none';
        },
      });
    } finally {
      resending = false;
      // Picks up the new resend time and count, or that the signup is gone.
      if (status === 'ready') await load();
    }
  }

  onMount(() => {
    void load();
    const timer = setInterval(() => (now = Date.now()), 1000);
    return () => clearInterval(timer);
  });
</script>

<Card.Root>
  <Card.Header class="text-center">
    <Card.Title class="text-xl"><h1>{m.auth_activate_title()}</h1></Card.Title>
    <Card.Description>
      {#if status === 'loading'}
        {m.auth_activate_loading()}
      {:else if status === 'ready' && pending}
        <ParaglideMessage message={m.auth_activate_description} inputs={{ email: pending.email }}>
          {#snippet address({ children })}
            <span class="text-foreground font-medium break-all">{@render children?.()}</span>
          {/snippet}
        </ParaglideMessage>
      {:else if status === 'gone'}
        {m.auth_activate_gone()}
      {:else if status === 'error'}
        {m.auth_activate_load_failed()}
      {:else}
        {m.auth_activate_none()}
      {/if}
    </Card.Description>
  </Card.Header>
  {#if status === 'ready' && pending}
    <Card.Content>
      <form
        class="flex flex-col items-center gap-4"
        onsubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <InputOTP.Root
          maxlength={CODE_LENGTH}
          pattern={REGEXP_ONLY_DIGITS_AND_CHARS}
          pasteTransformer={(text) => text.replace(/[^a-z0-9]/gi, '')}
          bind:value={() => code, (v) => (code = v.toUpperCase())}
          onComplete={() => void submit()}
          disabled={submitting}
          autocomplete="one-time-code"
          aria-label={m.auth_activate_code_label()}
          aria-invalid={codeError !== null}
          autofocus
        >
          {#snippet children({ cells })}
            <InputOTP.Group>
              {#each cells.slice(0, GROUP_LENGTH) as cell, i (i)}
                <InputOTP.Slot {cell} class="font-mono" aria-invalid={codeError !== null} />
              {/each}
            </InputOTP.Group>
            <InputOTP.Separator />
            <InputOTP.Group>
              {#each cells.slice(GROUP_LENGTH) as cell, i (i)}
                <InputOTP.Slot {cell} class="font-mono" aria-invalid={codeError !== null} />
              {/each}
            </InputOTP.Group>
          {/snippet}
        </InputOTP.Root>

        {#if codeError}
          <p class="text-destructive text-center text-sm" role="alert">{codeError}</p>
        {:else}
          <p class="text-muted-foreground text-center text-sm">{m.auth_activate_code_hint()}</p>
        {/if}

        <Button type="submit" class="w-full" disabled={code.length !== CODE_LENGTH || submitting}>
          {m.auth_activate_submit()}
        </Button>

        {#if pending.resendsRemaining <= 0}
          <p class="text-muted-foreground text-center text-sm">
            {m.auth_activate_resend_exhausted()}
          </p>
        {:else}
          <Button
            variant="link"
            size="sm"
            disabled={resending || resendWaitMs > 0}
            onclick={() => void resend()}
          >
            {resendWaitMs > 0
              ? m.auth_activate_resend_in({ time: formatWait(resendWaitMs) })
              : m.auth_activate_resend()}
          </Button>
        {/if}
      </form>
    </Card.Content>
  {:else if status === 'none' || status === 'gone'}
    <Card.Content class="flex flex-col gap-2">
      <Button class="w-full" href={resolve('signup')}>{m.auth_activate_sign_up()}</Button>
      {#if status === 'none'}
        <Button variant="outline" class="w-full" href={resolve('login')}>
          {m.auth_activate_sign_in()}
        </Button>
      {/if}
    </Card.Content>
  {:else if status === 'error'}
    <Card.Content>
      <Button class="w-full" onclick={() => void retry()}>{m.auth_activate_retry()}</Button>
    </Card.Content>
  {/if}
</Card.Root>
