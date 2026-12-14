<script lang="ts" module>
  export interface AvatarSelection {
    file: File;
    /** Object URL of `file`, owned by whoever created the selection. */
    url: string;
    image: HTMLImageElement;
    animated: boolean;
  }
</script>

<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import { authenticatedAccountUploadAvatar } from '#lib/api/index.js';
  import type { DialogContentProps } from '@openshock/svelte-core/components/dialog-manager';
  import { Button } from '@openshock/svelte-core/components/ui/button';
  import * as Dialog from '@openshock/svelte-core/components/ui/dialog';
  import { Spinner } from '@openshock/svelte-core/components/ui/spinner';
  import { handleApiError } from '#lib/errorhandling/apiErrorHandling.js';
  import { centeredCrop, renderCrop, type CropRect } from '#lib/utils/avatar-image.js';
  import { toast } from 'svelte-sonner';
  import AvatarCropper from './avatar-cropper.svelte';

  interface Props extends DialogContentProps {
    selection: AvatarSelection;
    /** Called on success, also when the dialog was dismissed while the upload was running. */
    onUploaded: (image: string) => void;
  }

  let { selection, onUploaded, resolve, close }: Props = $props();

  let uploading = $state(false);
  // Starts as the centered square, the cropper then moves it.
  // svelte-ignore state_referenced_locally
  let crop = $state<CropRect>(
    centeredCrop(selection.image.naturalWidth, selection.image.naturalHeight)
  );

  async function upload() {
    if (uploading) return;
    uploading = true;
    try {
      // An animation is sent as it is, the API crops it to a centered square.
      const file = selection.animated
        ? selection.file
        : new File([await renderCrop(selection.image, crop)], 'avatar.png', { type: 'image/png' });
      const { image } = await authenticatedAccountUploadAvatar({ body: { file } });
      onUploaded(image);
      toast.success(m.profile_avatar_toast_uploaded());
      resolve();
    } catch (error) {
      await handleApiError(error);
    } finally {
      uploading = false;
    }
  }
</script>

<Dialog.Header>
  <Dialog.Title>{m.profile_avatar_dialog_title()}</Dialog.Title>
  <Dialog.Description>
    {selection.animated
      ? m.profile_avatar_dialog_animated_desc()
      : m.profile_avatar_dialog_crop_desc()}
  </Dialog.Description>
</Dialog.Header>

{#if selection.animated}
  <div class="flex justify-center">
    <img
      src={selection.url}
      alt=""
      class="bg-muted size-48 rounded-full object-cover object-center"
    />
  </div>
{:else}
  <AvatarCropper
    src={selection.url}
    width={selection.image.naturalWidth}
    height={selection.image.naturalHeight}
    bind:crop
    disabled={uploading}
  />
{/if}

<Dialog.Footer>
  <Button variant="outline" disabled={uploading} onclick={close}>
    {m.common_cancel()}
  </Button>
  <Button disabled={uploading} onclick={upload}>
    {#if uploading}<Spinner class="size-4" />{/if}
    {m.profile_avatar_upload_confirm()}
  </Button>
</Dialog.Footer>
