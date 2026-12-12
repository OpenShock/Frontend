<script lang="ts">
  import { adminRemoveUserAvatar } from '#lib/api/index.js';
  import { Button } from '@openshock/svelte-core/components/ui/button';
  import * as Dialog from '@openshock/svelte-core/components/ui/dialog';
  import { Label } from '@openshock/svelte-core/components/ui/label';
  import { Textarea } from '@openshock/svelte-core/components/ui/textarea';
  import { handleApiError } from '#lib/errorhandling/apiErrorHandling.js';
  import { toast } from 'svelte-sonner';

  interface Props {
    open: boolean;
    userId: string;
    userName: string;
    onChanged: () => void;
  }

  let { open = $bindable<boolean>(), userId, userName, onChanged }: Props = $props();

  let reason = $state('');
  let isSubmitting = $state(false);

  function removeAvatar() {
    isSubmitting = true;
    adminRemoveUserAvatar({ path: { userId }, query: { reason: reason.trim() || undefined } })
      .then(() => {
        onChanged();
        toast.success('Removed avatar');
        open = false;
        reason = '';
      })
      .catch(handleApiError)
      .finally(() => (isSubmitting = false));
  }
</script>

<Dialog.Root bind:open={() => open, (o) => (open = o)}>
  <Dialog.Content>
    <Dialog.Header>
      <Dialog.Title>Remove avatar</Dialog.Title>
      <Dialog.Description>
        Removes the avatar <strong>{userName}</strong> uploaded. They are shown their Gravatar again,
        or the OpenShock icon if they turned Gravatar off. Nothing changes if they have no uploaded avatar.
      </Dialog.Description>
    </Dialog.Header>
    <div class="flex flex-col gap-2">
      <Label for="remove-avatar-reason">Reason (optional)</Label>
      <Textarea id="remove-avatar-reason" bind:value={reason} />
    </div>
    <Dialog.Footer>
      <Button variant="outline" onclick={() => (open = false)}>Cancel</Button>
      <Button variant="destructive" onclick={removeAvatar} disabled={isSubmitting}>
        Remove avatar
      </Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
