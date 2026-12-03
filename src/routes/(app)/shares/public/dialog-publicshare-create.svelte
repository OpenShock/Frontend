<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import { shareLinksCreatePublicShare } from '#lib/api/index.js';
  import ExpirationPicker from '#lib/components/ExpirationPicker.svelte';
  import { TextInput } from '@openshock/svelte-core/components/input';
  import { Button } from '@openshock/svelte-core/components/ui/button';
  import * as Dialog from '@openshock/svelte-core/components/ui/dialog';
  import { handleApiError } from '#lib/errorhandling/apiErrorHandling.js';
  import { toast } from 'svelte-sonner';
  import SlugInput from '#lib/components/public-share/SlugInput.svelte';
  import { isValidSlug, normalizeSlug } from '#lib/utils/slug.js';
  import {
    isValidSharePassword,
    PUBLIC_SHARE_PASSWORD_MAX_LENGTH,
    PUBLIC_SHARE_PASSWORD_MIN_LENGTH,
  } from '#lib/utils/public-share-unlock.js';
  import { PasswordInput } from '@openshock/svelte-core/components/input';

  interface Props {
    open: boolean;
    onCreated: () => void;
  }

  let { open = $bindable<boolean>(), onCreated }: Props = $props();

  let name = $state('');
  let expireOption = $state('never');
  let expireInstant = $state<Temporal.Instant | null>(null);
  let slug = $state('');
  let password = $state('');

  const normalizedSlug = $derived(normalizeSlug(slug));
  const slugValid = $derived(normalizedSlug === '' || isValidSlug(normalizedSlug));
  const passwordValid = $derived(password === '' || isValidSharePassword(password));
  const expiryValid = $derived(expireOption !== 'custom' || expireInstant !== null);

  let submitting = $state(false);

  async function createShareLink() {
    if (submitting || !slugValid || !expiryValid || !passwordValid) return;
    submitting = true;
    try {
      await shareLinksCreatePublicShare({
        body: {
          name,
          expiresOn: expireInstant ?? undefined,
          slug: normalizedSlug || null,
          password: password || null,
        },
      });
      onCreated();
      toast.success(m.public_share_toast_created());
      open = false;
      name = '';
      slug = '';
      password = '';
      expireOption = 'never';
      expireInstant = null;
    } catch (error) {
      await handleApiError(error);
    } finally {
      submitting = false;
    }
  }
</script>

<Dialog.Root bind:open={() => open, (o) => (open = o)}>
  <Dialog.Content>
    <Dialog.Header>
      <Dialog.Title>{m.public_share_create_title()}</Dialog.Title>
    </Dialog.Header>
    <TextInput label={m.common_name()} bind:value={name} />
    <SlugInput bind:value={slug} />
    <ExpirationPicker bind:option={expireOption} bind:instant={expireInstant} />
    <PasswordInput
      label={m.public_share_password_optional()}
      autocomplete="new-password"
      bind:value={password}
      validate={passwordValid
        ? null
        : {
            valid: false,
            message: m.public_share_password_length({
              min: PUBLIC_SHARE_PASSWORD_MIN_LENGTH,
              max: PUBLIC_SHARE_PASSWORD_MAX_LENGTH,
            }),
          }}
    />

    <Dialog.Footer>
      <Button variant="outline" onclick={() => (open = false)}>{m.common_cancel()}</Button>
      <Button
        onclick={createShareLink}
        disabled={submitting || !slugValid || !expiryValid || !passwordValid}
      >
        {m.common_create()}
      </Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
