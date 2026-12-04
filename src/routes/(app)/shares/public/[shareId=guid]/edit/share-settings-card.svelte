<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import { shareLinksEditPublicShare } from '#lib/api/index.js';
  import type { PublicShareResponse } from '#lib/api/index.js';
  import ExpirationPicker from '#lib/components/ExpirationPicker.svelte';
  import ShareLinkInput from '#lib/components/ShareLinkInput.svelte';
  import SlugInput from '#lib/components/public-share/SlugInput.svelte';
  import { handleApiError } from '#lib/errorhandling/apiErrorHandling.js';
  import { publicSharePath } from '#lib/utils/public-share.js';
  import { isValidSlug, normalizeSlug } from '#lib/utils/slug.js';
  import { TextInput } from '@openshock/svelte-core/components/input';
  import { Button } from '@openshock/svelte-core/components/ui/button';
  import * as Card from '@openshock/svelte-core/components/ui/card';
  import { Spinner } from '@openshock/svelte-core/components/ui/spinner';
  import { untrack } from 'svelte';
  import { toast } from 'svelte-sonner';

  interface Props {
    share: PublicShareResponse;
  }

  let { share = $bindable() }: Props = $props();

  let name = $state(untrack(() => share.name));
  let slug = $state(untrack(() => share.slug ?? ''));
  let expireOption = $state(untrack(() => (share.expiresOn ? 'custom' : 'never')));
  let expireInstant = $state<Temporal.Instant | null>(untrack(() => share.expiresOn ?? null));
  let saving = $state(false);

  const normalizedSlug = $derived(normalizeSlug(slug));
  const slugValid = $derived(normalizedSlug === '' || isValidSlug(normalizedSlug));
  const expiryValid = $derived(expireOption !== 'custom' || expireInstant !== null);

  const hasChanges = $derived(
    name !== share.name ||
      (normalizedSlug || null) !== (share.slug ?? null) ||
      (expireInstant?.epochMilliseconds ?? null) !== (share.expiresOn?.epochMilliseconds ?? null)
  );

  async function save() {
    if (saving || !slugValid || !expiryValid) return;
    saving = true;
    const submittedSlug = normalizedSlug;
    try {
      const updated = await shareLinksEditPublicShare({
        path: { publicShareId: share.id },
        body: { name, slug: submittedSlug || null, expiresOn: expireInstant },
      });
      share.name = updated.name;
      share.slug = updated.slug;
      share.expiresOn = updated.expiresOn;
      // Keep a slug typed while the request was in flight
      if (normalizeSlug(slug) === submittedSlug) slug = updated.slug ?? '';
      toast.success(m.public_share_toast_settings_saved());
    } catch (error) {
      await handleApiError(error);
    } finally {
      saving = false;
    }
  }
</script>

<Card.Root>
  <Card.Header>
    <Card.Title>{m.public_share_settings_title()}</Card.Title>
    <Card.Description>{m.public_share_settings_desc()}</Card.Description>
  </Card.Header>
  <Card.Content class="flex flex-1 flex-col gap-4">
    <div class="flex flex-col gap-2">
      <span class="text-sm font-medium">{m.public_share_link_label()}</span>
      <ShareLinkInput path={publicSharePath(share)} />
    </div>
    <TextInput label={m.common_name()} bind:value={name} />
    <SlugInput bind:value={slug} />
    <ExpirationPicker bind:option={expireOption} bind:instant={expireInstant} />
  </Card.Content>
  <Card.Footer>
    <Button
      disabled={saving || !hasChanges || !slugValid || !expiryValid || !name.trim()}
      onclick={save}
    >
      {#if saving}<Spinner class="size-4" />{/if}
      {m.common_save_changes()}
    </Button>
  </Card.Footer>
</Card.Root>
