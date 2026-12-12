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
  import { Button } from '@openshock/svelte-core/components/ui/button';
  import * as Dialog from '@openshock/svelte-core/components/ui/dialog';
  import { Spinner } from '@openshock/svelte-core/components/ui/spinner';
  import { handleApiError } from '#lib/errorhandling/apiErrorHandling.js';
  import { centeredCrop, renderCrop, type CropRect } from '#lib/utils/avatar-image.js';
  import { toast } from 'svelte-sonner';
  import AvatarCropper from './avatar-cropper.svelte';

  interface Props {
    open: boolean;
    selection: AvatarSelection | null;
    onUploaded: (image: string) => void;
  }

  let { open = $bindable(false), selection, onUploaded }: Props = $props();

  let uploading = $state(false);
  // Starts over from the centered square for each picked image, the cropper then moves it.
  let crop = $derived<CropRect>(
    selection
      ? centeredCrop(selection.image.naturalWidth, selection.image.naturalHeight)
      : { x: 0, y: 0, size: 1 }
  );

  async function upload() {
    if (!selection || uploading) return;
    uploading = true;
    try {
      // An animation is sent as it is, the API crops it to a centered square.
      const file = selection.animated
        ? selection.file
        : new File([await renderCrop(selection.image, crop)], 'avatar.png', { type: 'image/png' });
      const { image } = await authenticatedAccountUploadAvatar({ body: { file } });
      onUploaded(image);
      toast.success(m.profile_avatar_toast_uploaded());
      open = false;
    } catch (error) {
      await handleApiError(error);
    } finally {
      uploading = false;
    }
  }
</script>

<Dialog.Root bind:open={() => open, (o) => !uploading && (open = o)}>
  <Dialog.Content>
    <Dialog.Header>
      <Dialog.Title>{m.profile_avatar_dialog_title()}</Dialog.Title>
      <Dialog.Description>
        {selection?.animated
          ? m.profile_avatar_dialog_animated_desc()
          : m.profile_avatar_dialog_crop_desc()}
      </Dialog.Description>
    </Dialog.Header>

    {#if selection}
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
    {/if}

    <Dialog.Footer>
      <Button variant="outline" disabled={uploading} onclick={() => (open = false)}>
        {m.common_cancel()}
      </Button>
      <Button disabled={!selection || uploading} onclick={upload}>
        {#if uploading}<Spinner class="size-4" />{/if}
        {m.profile_avatar_upload_confirm()}
      </Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
