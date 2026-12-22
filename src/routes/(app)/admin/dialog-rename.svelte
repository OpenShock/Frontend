<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import { TextInput } from '@openshock/svelte-core/components/input';
  import { Button } from '@openshock/svelte-core/components/ui/button';
  import * as Dialog from '@openshock/svelte-core/components/ui/dialog';
  import { handleApiError } from '#lib/errorhandling/apiErrorHandling.js';
  import { toast } from 'svelte-sonner';

  // Hub and shocker names share the same limit on the API.
  const MAX_NAME_LENGTH = 64;

  interface Props {
    open: boolean;
    title: string;
    /** Toast shown once the rename went through. */
    renamedMessage: string;
    currentName: string;
    rename: (name: string) => Promise<unknown>;
    onChanged: () => void;
  }

  let {
    open = $bindable<boolean>(),
    title,
    renamedMessage,
    currentName,
    rename,
    onChanged,
  }: Props = $props();

  let name = $state('');
  let isSubmitting = $state(false);

  let trimmed = $derived(name.trim());
  let valid = $derived(
    trimmed.length > 0 &&
      trimmed.length <= MAX_NAME_LENGTH &&
      trimmed !== currentName &&
      !isSubmitting
  );

  function submit() {
    isSubmitting = true;
    rename(trimmed)
      .then(() => {
        onChanged();
        toast.success(renamedMessage);
        open = false;
        name = '';
      })
      .catch(handleApiError)
      .finally(() => (isSubmitting = false));
  }
</script>

<Dialog.Root bind:open={() => open, (o) => (open = o)}>
  <Dialog.Content>
    <Dialog.Header>
      <Dialog.Title>{title}</Dialog.Title>
      <Dialog.Description>{m.admin_rename_desc({ name: currentName })}</Dialog.Description>
    </Dialog.Header>
    <TextInput label={m.admin_rename_new_name()} placeholder={currentName} bind:value={name} />
    <Dialog.Footer>
      <Button variant="outline" onclick={() => (open = false)}>{m.common_cancel()}</Button>
      <Button onclick={submit} disabled={!valid}>{m.admin_rename()}</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
