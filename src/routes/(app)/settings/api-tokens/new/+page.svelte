<script lang="ts" module>
  import { PermissionType } from '#lib/api/index.js';
  import { permissionCategoryIcon, permissionDescription } from '#lib/i18n/token-permissions.js';
  import type { ValidationResult } from '@openshock/svelte-core/types';

  const permissionOrder = Object.values(PermissionType);

  function nameValidation(name: string): ValidationResult {
    if (name.length === 0) return { valid: false, message: m.token_name_required() };
    if (name.length > 32) return { valid: false, message: m.token_name_too_long() };
    return { valid: true };
  }
</script>

<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import { ParaglideMessage } from '@inlang/paraglide-js-svelte';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { ControlLimitMode, tokensCreateTokenV2 } from '#lib/api/index.js';
  import type { ShockerControlSettings } from '#lib/api/index.js';
  import { Container, CopyInput } from '@openshock/svelte-core/components';
  import { Spinner } from '@openshock/svelte-core/components/ui/spinner';
  import { Button } from '@openshock/svelte-core/components/ui/button';
  import * as Card from '@openshock/svelte-core/components/ui/card';
  import { handleApiError } from '#lib/errorhandling/apiErrorHandling.js';
  import { registerBreadcrumbs } from '#lib/state/breadcrumbs-state.svelte.js';
  import { isValidTokenRedirectUri } from '#lib/utils/url.js';
  import { intlLocale } from '#lib/i18n/intl.js';
  import { Collapsible } from 'bits-ui';
  import { userState } from '#lib/state/user-state.svelte.js';
  import LogoMark from '#lib/components/svg/LogoMark.svelte';
  import * as Avatar from '@openshock/svelte-core/components/ui/avatar';
  import AppWindow from '@lucide/svelte/icons/app-window';
  import ArrowLeftRight from '@lucide/svelte/icons/arrow-left-right';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import CircleCheck from '@lucide/svelte/icons/circle-check';
  import Clock from '@lucide/svelte/icons/clock';
  import KeyRound from '@lucide/svelte/icons/key-round';
  import { toast } from 'svelte-sonner';
  import {
    defaultShockerControl,
    durationRange,
    intensityRange,
  } from '../shocker-control-settings.svelte';
  import TokenEditor from '../token-editor.svelte';

  registerBreadcrumbs(() => [
    { label: m.sidebar_group_settings(), href: 'settings/account' },
    { label: m.sidebar_settings_api_tokens(), href: 'settings/api-tokens' },
    { label: m.token_new_breadcrumb() },
  ]);

  // Form state (prefilled from query params, then freely editable).
  let name = $state('');
  let expire = $state('never');
  let expireInstant = $state<Temporal.Instant | null>(null);
  let permissions = $state<PermissionType[]>([]);
  let shockerControl = $state<ShockerControlSettings>(defaultShockerControl());

  // External-request context.
  let redirectUri = $state<string | null>(null);
  let parseError = $state<string | null>(null);

  let creating = $state(false);
  let tokenSecret = $state<string | null>(null);

  let isExternal = $derived(redirectUri !== null);
  let nameValidationResult = $derived(nameValidation(name));

  // The requesting app's name, frozen at load so editing the token name doesn't rename the app.
  let appName = $state('');

  let grantedConsent = $derived(
    permissionOrder
      .filter((key) => permissions.includes(key))
      .map((key) => ({
        key,
        icon: permissionCategoryIcon(key.split('.')[0]),
        label: permissionDescription(key),
      }))
  );
  let limitsSummary = $derived(
    m.token_consent_limits({
      intensityMin: shockerControl.intensity.min,
      intensityMax: shockerControl.intensity.max,
      durationMin: (shockerControl.duration.min / 1000).toFixed(1),
      durationMax: (shockerControl.duration.max / 1000).toFixed(1),
    })
  );
  let expirySummary = $derived(
    expireInstant
      ? m.token_consent_expires({
          date: expireInstant.toLocaleString(intlLocale(), {
            dateStyle: 'medium',
            timeStyle: 'short',
          }),
        })
      : m.token_consent_never_expires()
  );

  function clampInt(value: string | null, min: number, max: number, fallback: number): number {
    if (value === null) return fallback;
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, Math.round(n)));
  }

  function parseMode(value: string | null, fallback: ControlLimitMode): ControlLimitMode {
    if (value === ControlLimitMode.Lerp) return ControlLimitMode.Lerp;
    if (value === ControlLimitMode.Clamp) return ControlLimitMode.Clamp;
    return fallback;
  }

  function parseQueryParams() {
    const params = page.url.searchParams;

    redirectUri = params.get('redirect_uri');
    const external = redirectUri !== null;

    // Reject redirect targets that could exfiltrate the freshly minted token to
    // an attacker (remote http(s) origins, javascript:/data: schemes, …).
    if (redirectUri !== null && !isValidTokenRedirectUri(redirectUri)) {
      redirectUri = null;
      parseError = m.token_redirect_not_allowed();
      return;
    }

    const qName = params.get('name');
    const qPermissions = params.get('permissions');

    // An external request must declare what it wants.
    if (external && (!qName || !qPermissions)) {
      parseError = m.token_params_missing();
      return;
    }

    if (qName) name = appName = qName;

    if (qPermissions) {
      const requested = qPermissions.split(',').filter(Boolean);
      const invalid = requested.filter(
        (p) => !Object.values(PermissionType).includes(p as PermissionType)
      );
      if (invalid.length > 0) {
        parseError = m.token_invalid_permissions({ list: invalid.join(', ') });
        return;
      }
      permissions = requested as PermissionType[];
    } else if (!external) {
      // Sensible default for the in-app self-service flow.
      permissions = [PermissionType.ShockersUse];
    }

    const qExpiration = params.get('expiration');
    if (qExpiration) {
      try {
        expireInstant = Temporal.Instant.from(qExpiration);
        expire = 'custom';
      } catch {
        // Invalid datetime, leave the default ('never').
      }
    }

    const sc = defaultShockerControl();
    const i = intensityRange;
    const d = durationRange;
    sc.intensity.min = clampInt(params.get('intensity_min'), i.min, i.max, sc.intensity.min);
    sc.intensity.max = clampInt(params.get('intensity_max'), i.min, i.max, sc.intensity.max);
    if (sc.intensity.min > sc.intensity.max) {
      [sc.intensity.min, sc.intensity.max] = [sc.intensity.max, sc.intensity.min];
    }
    sc.intensity.mode = parseMode(params.get('intensity_mode'), sc.intensity.mode);
    sc.duration.min = clampInt(params.get('duration_min'), d.min, d.max, sc.duration.min);
    sc.duration.max = clampInt(params.get('duration_max'), d.min, d.max, sc.duration.max);
    if (sc.duration.min > sc.duration.max) {
      [sc.duration.min, sc.duration.max] = [sc.duration.max, sc.duration.min];
    }
    sc.duration.mode = parseMode(
      params.get('duration_mode'),
      sc.duration.mode ?? ControlLimitMode.Clamp
    );
    shockerControl = sc;
  }

  async function createToken() {
    if (!nameValidationResult.valid) return;
    creating = true;
    try {
      const response = await tokensCreateTokenV2({
        body: { name, validUntil: expireInstant, permissions, shockerControl },
      });
      tokenSecret = response.token;
      toast.success(m.token_toast_created());
      if (isExternal) redirectBack();
    } catch (error) {
      await handleApiError(error);
    } finally {
      creating = false;
    }
  }

  function redirectBack() {
    if (!tokenSecret || !redirectUri) return;
    // redirectUri was validated in parseQueryParams; encode the token so it
    // can't alter the URL structure of the (trusted) redirect target.
    const target = redirectUri.replace('%', encodeURIComponent(tokenSecret));
    window.location.href = target;
  }

  // Parse query params at init so child pickers receive the prefilled values immediately.
  parseQueryParams();
</script>

<Container class="items-center-safe justify-center-safe overflow-y-auto">
  <Card.Root
    class={isExternal && !tokenSecret && !parseError
      ? 'w-md max-w-full shrink-0'
      : 'w-lg max-w-full shrink-0'}
  >
    {#if parseError}
      <Card.Header>
        <Card.Title class="text-2xl"><h1>{m.token_request_title()}</h1></Card.Title>
      </Card.Header>
      <Card.Content>
        <span class="text-destructive">{parseError}</span>
      </Card.Content>
    {:else if tokenSecret && isExternal}
      <Card.Header>
        <Card.Title class="flex items-center gap-2 text-2xl">
          <CircleCheck class="text-success" />
          <h1>{m.token_access_granted()}</h1>
        </Card.Title>
        <Card.Description>
          <ParaglideMessage
            message={m.token_shared_redirecting}
            inputs={{ uri: redirectUri ?? '' }}
          >
            {#snippet b({ children })}<b>{@render children?.()}</b>{/snippet}
          </ParaglideMessage>
        </Card.Description>
      </Card.Header>
      <Card.Content>
        <span class="text-muted-foreground text-sm">
          {m.token_not_redirected()}
        </span>
      </Card.Content>
      <Card.Footer class="flex justify-end space-x-2">
        <Button variant="outline" onclick={redirectBack}>{m.common_retry()}</Button>
        <Button href={resolve('settings/api-tokens')}>{m.token_finish()}</Button>
      </Card.Footer>
    {:else if tokenSecret}
      <Card.Header>
        <Card.Title class="flex items-center gap-2 text-2xl">
          <CircleCheck class="text-success" />
          <h1>{m.token_generated_title()}</h1>
        </Card.Title>
        <Card.Description>
          {m.token_copy_now()}
        </Card.Description>
      </Card.Header>
      <Card.Content class="flex flex-col space-y-4">
        <CopyInput value={tokenSecret}>
          {#snippet icon()}
            <KeyRound size="20" />
          {/snippet}
        </CopyInput>
      </Card.Content>

      <Card.Footer class="flex justify-end">
        <Button href={resolve('settings/api-tokens')}>{m.common_done()}</Button>
      </Card.Footer>
    {:else if isExternal}
      <Card.Header class="flex flex-col items-center gap-4 text-center">
        <div class="flex items-center gap-3" aria-hidden="true">
          <div class="bg-muted flex size-14 items-center justify-center rounded-2xl border">
            <AppWindow class="text-muted-foreground size-7" />
          </div>
          <ArrowLeftRight class="text-muted-foreground size-5" />
          <div class="bg-muted flex size-14 items-center justify-center rounded-2xl border">
            <LogoMark class="h-8" />
          </div>
        </div>
        <Card.Title class="text-xl font-normal">
          <h1>
            <ParaglideMessage message={m.token_consent_title} inputs={{ name: appName }}>
              {#snippet b({ children })}<b class="font-semibold break-all">
                  {@render children?.()}
                </b>{/snippet}
            </ParaglideMessage>
          </h1>
        </Card.Title>
        {#if userState.self}
          <div
            class="text-muted-foreground flex items-center gap-2 rounded-full border py-1 pr-3 pl-1 text-xs"
          >
            <Avatar.Root class="size-6">
              <Avatar.Image src={userState.self.avatar} alt={m.common_user_avatar()} />
              <Avatar.Fallback>{userState.self.name.slice(0, 1).toUpperCase()}</Avatar.Fallback>
            </Avatar.Root>
            <span>
              <ParaglideMessage
                message={m.token_consent_signed_in_as}
                inputs={{ user: userState.self.name }}
              >
                {#snippet b({ children })}<b class="text-foreground">
                    {@render children?.()}
                  </b>{/snippet}
              </ParaglideMessage>
            </span>
          </div>
        {/if}
      </Card.Header>

      <Card.Content class="flex flex-col gap-4">
        <div class="border-t pt-4">
          <p class="mb-3 text-sm">
            <ParaglideMessage message={m.token_consent_will_allow} inputs={{ name: appName }}>
              {#snippet b({ children })}<b class="break-all">{@render children?.()}</b>{/snippet}
            </ParaglideMessage>
          </p>
          <ul class="flex flex-col gap-3">
            {#each grantedConsent as perm (perm.key)}
              <li class="flex items-start gap-3">
                <div class="bg-muted flex size-8 shrink-0 items-center justify-center rounded-full">
                  <perm.icon class="size-4" />
                </div>
                <div class="flex min-h-8 flex-col justify-center">
                  <span class="text-sm">{perm.label}</span>
                  {#if perm.key === PermissionType.ShockersUse}
                    <span class="text-muted-foreground text-xs">{limitsSummary}</span>
                    {#if shockerControl.paused}
                      <span class="text-muted-foreground text-xs">
                        {m.token_consent_limits_paused()}
                      </span>
                    {/if}
                  {/if}
                </div>
              </li>
            {:else}
              <li class="text-muted-foreground text-sm">{m.token_consent_no_permissions()}</li>
            {/each}
            <li class="flex items-center gap-3">
              <div class="bg-muted flex size-8 shrink-0 items-center justify-center rounded-full">
                <Clock class="size-4" />
              </div>
              <span class="text-sm">{expirySummary}</span>
            </li>
          </ul>
        </div>

        <Collapsible.Root class="group/advanced border-t pt-3">
          <Collapsible.Trigger
            class="text-muted-foreground hover:text-foreground flex w-full cursor-pointer items-center gap-2 text-xs"
          >
            {m.token_consent_customize()}
            <ChevronDown
              class="ml-auto size-4 transition-transform group-data-[state=open]/advanced:rotate-180"
            />
          </Collapsible.Trigger>
          <Collapsible.Content class="flex flex-col space-y-4 pt-4">
            <p class="text-muted-foreground text-xs">{m.token_consent_customize_desc()}</p>
            <TokenEditor
              bind:name
              {nameValidationResult}
              bind:permissions
              bind:shockerControl
              bind:expire
              bind:expireInstant
              showExpiration
            />
          </Collapsible.Content>
        </Collapsible.Root>

        <div class="flex flex-col gap-2">
          <Button
            class="w-full"
            onclick={createToken}
            disabled={creating || !nameValidationResult.valid}
            color="yellow"
          >
            {#if creating}<Spinner />{:else}{m.token_allow()}{/if}
          </Button>
          <Button class="w-full" href={resolve('')} variant="outline">{m.common_cancel()}</Button>
        </div>

        <p class="text-muted-foreground text-center text-xs">
          <ParaglideMessage message={m.token_consent_redirect} inputs={{ uri: redirectUri ?? '' }}>
            {#snippet b({ children })}<b class="break-all">{@render children?.()}</b>{/snippet}
          </ParaglideMessage>
        </p>
      </Card.Content>
    {:else}
      <Card.Header>
        <Card.Title class="text-2xl"><h1>{m.token_new_title()}</h1></Card.Title>
        <Card.Description>{m.token_new_desc()}</Card.Description>
      </Card.Header>
      <Card.Content class="flex flex-col space-y-4">
        <TokenEditor
          bind:name
          {nameValidationResult}
          bind:permissions
          bind:shockerControl
          bind:expire
          bind:expireInstant
          showExpiration
        />
      </Card.Content>
      <Card.Footer class="flex justify-end space-x-2">
        <Button
          onclick={createToken}
          disabled={creating || !nameValidationResult.valid}
          color="yellow"
        >
          {#if creating}<Spinner />{:else}{m.token_generate()}{/if}
        </Button>
        <Button href={resolve('settings/api-tokens')} variant="outline">
          {m.common_cancel()}
        </Button>
      </Card.Footer>
    {/if}
  </Card.Root>
</Container>
