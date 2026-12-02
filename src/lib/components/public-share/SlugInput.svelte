<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import { TextInput } from '@openshock/svelte-core/components/input';
  import type { ValidationResult } from '@openshock/svelte-core/types';
  import { userState } from '#lib/state/user-state.svelte.js';
  import { getSiteShortURL } from '#lib/utils/url.js';
  import { isValidSlug, normalizeSlug } from '#lib/utils/slug.js';

  interface Props {
    value: string;
  }

  let { value = $bindable() }: Props = $props();

  const normalized = $derived(normalizeSlug(value));

  const validationResult = $derived<ValidationResult | null>(
    normalized === ''
      ? { valid: true, message: m.public_share_custom_url_optional(), color: 'gray' }
      : isValidSlug(normalized)
        ? {
            valid: true,
            message: previewUrl(normalized),
            color: 'gray',
          }
        : { valid: false, message: m.public_share_slug_invalid() }
  );

  function previewUrl(slug: string): string {
    const name = userState.self?.name;
    if (!name) return slug;
    const url = getSiteShortURL(`u/${encodeURIComponent(name)}/${slug}`);
    return url.host + decodeURIComponent(url.pathname);
  }
</script>

<TextInput
  label={m.public_share_custom_url()}
  placeholder="my-share"
  autocomplete="off"
  bind:value
  {validationResult}
/>
