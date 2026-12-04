<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import { shareLinksSetPublicSharePassword } from '#lib/api/index.js';
  import type { PublicShareResponse } from '#lib/api/index.js';
  import { LockKeyhole, LockKeyholeOpen } from '@lucide/svelte';
  import { handleApiError } from '#lib/errorhandling/apiErrorHandling.js';
  import {
    isValidSharePassword,
    PUBLIC_SHARE_PASSWORD_MAX_LENGTH,
    PUBLIC_SHARE_PASSWORD_MIN_LENGTH,
  } from '#lib/utils/public-share-unlock.js';
  import { PasswordInput } from '@openshock/svelte-core/components/input';
  import { Button } from '@openshock/svelte-core/components/ui/button';
  import * as Card from '@openshock/svelte-core/components/ui/card';
  import { Spinner } from '@openshock/svelte-core/components/ui/spinner';
  import { toast } from 'svelte-sonner';

  interface Props {
    share: PublicShareResponse;
  }

  let { share = $bindable() }: Props = $props();

  let password = $state('');
  let saving = $state(false);

  const passwordValid = $derived(isValidSharePassword(password));

  async function setPassword(newPassword: string | null) {
    if (saving) return;
    saving = true;
    try {
      const updated = await shareLinksSetPublicSharePassword({
        path: { publicShareId: share.id },
        body: { password: newPassword },
      });
      share.passwordProtected = updated.hasPassword;
      password = '';
      toast.success(
        updated.hasPassword
          ? m.public_share_password_toast_set()
          : m.public_share_password_toast_removed()
      );
    } catch (error) {
      await handleApiError(error);
    } finally {
      saving = false;
    }
  }
</script>

<Card.Root>
  <Card.Header>
    <Card.Title>{m.public_share_password_title()}</Card.Title>
    <Card.Description>{m.public_share_password_settings_desc()}</Card.Description>
  </Card.Header>
  <Card.Content class="flex flex-1 flex-col gap-4">
    <p class="flex items-center gap-2 text-sm">
      {#if share.passwordProtected}
        <LockKeyhole class="size-4" />{m.public_share_password_status_on()}
      {:else}
        <LockKeyholeOpen class="text-muted-foreground size-4" />
        <span class="text-muted-foreground">{m.public_share_password_status_off()}</span>
      {/if}
    </p>
    <div class="max-w-sm">
      <PasswordInput
        label={share.passwordProtected
          ? m.public_share_password_new()
          : m.public_share_password_label()}
        autocomplete="new-password"
        bind:value={password}
        validate={password && !passwordValid
          ? {
              valid: false,
              message: m.public_share_password_length({
                min: PUBLIC_SHARE_PASSWORD_MIN_LENGTH,
                max: PUBLIC_SHARE_PASSWORD_MAX_LENGTH,
              }),
            }
          : null}
      />
    </div>
  </Card.Content>
  <Card.Footer class="flex flex-wrap gap-2">
    <Button disabled={saving || !passwordValid} onclick={() => setPassword(password)}>
      {#if saving}<Spinner class="size-4" />{/if}
      {share.passwordProtected ? m.public_share_password_change() : m.public_share_password_set()}
    </Button>
    {#if share.passwordProtected}
      <Button variant="outline" disabled={saving} onclick={() => setPassword(null)}>
        {m.public_share_password_remove()}
      </Button>
    {/if}
  </Card.Footer>
</Card.Root>
