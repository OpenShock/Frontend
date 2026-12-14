<script lang="ts" module>
  export interface AvatarSettings {
    /** Whether the shown image is one the user uploaded. */
    hasAvatar: boolean;
    useGravatar: boolean;
  }
</script>

<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import {
    authenticatedAccountRemoveAvatar,
    authenticatedAccountSetUseGravatar,
    authenticatedAccountUploadAvatar,
  } from '#lib/api/index.js';
  import { Trash2, Upload } from '@lucide/svelte';
  import { dialog, type DialogRenderProps } from '@openshock/svelte-core/components/dialog-manager';
  import * as Avatar from '@openshock/svelte-core/components/ui/avatar';
  import { Button } from '@openshock/svelte-core/components/ui/button';
  import * as Card from '@openshock/svelte-core/components/ui/card';
  import { Spinner } from '@openshock/svelte-core/components/ui/spinner';
  import { Switch } from '@openshock/svelte-core/components/ui/switch';
  import { handleApiError } from '#lib/errorhandling/apiErrorHandling.js';
  import { backendMetadata } from '#lib/state/backend-metadata-state.svelte.js';
  import { userState } from '#lib/state/user-state.svelte.js';
  import type { ApiUserSelf } from '#lib/types/ApiUser.js';
  import {
    AVATAR_ACCEPT,
    AVATAR_MAX_BYTES,
    AVATAR_MAX_DIMENSION,
    isAnimatedImage,
    sniffImageFormat,
  } from '#lib/utils/avatar-image.js';
  import { onDestroy } from 'svelte';
  import { toast } from 'svelte-sonner';
  import AvatarUploadDialog, { type AvatarSelection } from './dialog-avatar-upload.svelte';

  interface Props {
    self: ApiUserSelf;
    settings: AvatarSettings;
  }

  let { self, settings = $bindable() }: Props = $props();

  const uploadEnabled = $derived(backendMetadata.state?.isAvatarUploadEnabled ?? false);
  const gravatarEnabled = $derived(backendMetadata.state?.isGravatarEnabled ?? false);
  // An avatar uploaded before the instance turned uploads off can still be removed.
  const visible = $derived(uploadEnabled || gravatarEnabled || settings.hasAvatar);

  let fileInput = $state<HTMLInputElement | null>(null);
  // One avatar change at a time, so a late response cannot overwrite a newer one.
  let busy = $state<'upload' | 'remove' | 'gravatar' | null>(null);
  let destroyed = false;

  onDestroy(() => (destroyed = true));

  async function onFilePicked(e: Event & { currentTarget: HTMLInputElement }) {
    const input = e.currentTarget;
    const file = input.files?.[0];
    // Cleared so picking the same file again fires another change event.
    input.value = '';
    if (!file) return;

    const bytes = new Uint8Array(await file.arrayBuffer());
    const format = sniffImageFormat(bytes);
    if (!format) {
      toast.error(m.profile_avatar_invalid_type());
      return;
    }

    // A still is cropped and re-encoded here, so the upload limits only apply to animations.
    const animated = isAnimatedImage(bytes, format);
    if (animated && file.size > AVATAR_MAX_BYTES) {
      toast.error(m.profile_avatar_too_large({ max: AVATAR_MAX_BYTES / (1024 * 1024) }));
      return;
    }

    const url = URL.createObjectURL(file);
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
    } catch {
      URL.revokeObjectURL(url);
      if (!destroyed) toast.error(m.profile_avatar_unreadable());
      return;
    }

    // Left the page while the image was decoding, nothing is shown for it any more.
    if (destroyed) {
      URL.revokeObjectURL(url);
      return;
    }

    if (animated && Math.max(image.naturalWidth, image.naturalHeight) > AVATAR_MAX_DIMENSION) {
      URL.revokeObjectURL(url);
      toast.error(m.profile_avatar_dimensions_too_large({ max: AVATAR_MAX_DIMENSION }));
      return;
    }

    try {
      await dialog.open<AvatarSelection>({
        data: { file, url, image, animated },
        contentSnippet: uploadSnippet,
      });
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function upload(file: File) {
    busy = 'upload';
    try {
      const { image } = await authenticatedAccountUploadAvatar({ body: { file } });
      userState.setSelfAvatar(image);
      settings.hasAvatar = true;
    } finally {
      busy = null;
    }
  }

  async function remove() {
    if (busy) return;
    const { confirmed } = await dialog.confirm({
      title: m.profile_avatar_remove(),
      desc: m.profile_avatar_remove_confirm_desc(),
      confirmButtonText: m.common_remove(),
    });
    if (!confirmed || busy) return;
    busy = 'remove';
    try {
      const { image } = await authenticatedAccountRemoveAvatar();
      userState.setSelfAvatar(image);
      settings.hasAvatar = false;
      toast.success(m.profile_avatar_toast_removed());
    } catch (error) {
      await handleApiError(error);
    } finally {
      busy = null;
    }
  }

  async function setUseGravatar(enabled: boolean) {
    if (busy) return;
    busy = 'gravatar';
    const previous = settings.useGravatar;
    settings.useGravatar = enabled;
    try {
      const { image } = await authenticatedAccountSetUseGravatar({ body: { enabled } });
      userState.setSelfAvatar(image);
    } catch (error) {
      settings.useGravatar = previous;
      await handleApiError(error);
    } finally {
      busy = null;
    }
  }
</script>

{#snippet uploadSnippet({ data, resolve, close }: DialogRenderProps<AvatarSelection>)}
  <AvatarUploadDialog selection={data} {upload} {resolve} {close} />
{/snippet}

{#if visible}
  <Card.Root>
    <Card.Header>
      <Card.Title>{m.profile_avatar_title()}</Card.Title>
      <Card.Description>{m.profile_avatar_desc()}</Card.Description>
    </Card.Header>
    <Card.Content class="flex flex-col gap-4">
      <div class="flex flex-wrap items-center gap-4">
        <Avatar.Root class="size-20 shrink-0">
          <Avatar.Image src={self.avatar} alt={m.common_user_avatar()} />
          <Avatar.Fallback class="text-2xl">{self.name.charAt(0)}</Avatar.Fallback>
        </Avatar.Root>
        <div class="flex min-w-0 flex-col gap-2">
          <div class="flex flex-wrap gap-2">
            {#if uploadEnabled}
              <input
                bind:this={fileInput}
                type="file"
                accept={AVATAR_ACCEPT}
                class="hidden"
                aria-label={m.profile_avatar_upload()}
                onchange={onFilePicked}
              />
              <Button variant="outline" disabled={busy !== null} onclick={() => fileInput?.click()}>
                <Upload />{m.profile_avatar_upload()}
              </Button>
            {/if}
            {#if settings.hasAvatar}
              <Button variant="outline" disabled={busy !== null} onclick={remove}>
                {#if busy === 'remove'}<Spinner class="size-4" />{:else}<Trash2 />{/if}
                {m.profile_avatar_remove()}
              </Button>
            {/if}
          </div>
          {#if uploadEnabled}
            <span class="text-muted-foreground text-xs">{m.profile_avatar_hint()}</span>
          {/if}
        </div>
      </div>

      {#if gravatarEnabled}
        <label
          class="border-border/60 flex cursor-pointer items-center justify-between gap-4 rounded-md border px-4 py-3"
        >
          <span class="flex flex-col">
            <span class="text-sm font-medium">{m.profile_avatar_gravatar_toggle()}</span>
            <span class="text-muted-foreground text-xs">{m.profile_avatar_gravatar_hint()}</span>
          </span>
          <Switch
            checked={settings.useGravatar}
            disabled={busy !== null}
            onCheckedChange={setUseGravatar}
          />
        </label>
      {/if}
    </Card.Content>
  </Card.Root>
{/if}
