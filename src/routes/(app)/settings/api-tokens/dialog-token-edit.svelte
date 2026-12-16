<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import { tokensEditTokenV2 } from '#lib/api/index.js';
  import type { ShockerControlSettings, TokenResponseV2 } from '#lib/api/index.js';
  import type { DialogContentProps } from '@openshock/svelte-core/components/dialog-manager';
  import { Button } from '@openshock/svelte-core/components/ui/button';
  import * as Dialog from '@openshock/svelte-core/components/ui/dialog';
  import { handleApiError } from '#lib/errorhandling/apiErrorHandling.js';
  import type { ValidationResult } from '@openshock/svelte-core/types';
  import { toast } from 'svelte-sonner';
  import TokenEditor from './token-editor.svelte';

  export type TokenEditResult = Pick<TokenResponseV2, 'name' | 'permissions' | 'shockerControl'>;

  interface Props extends DialogContentProps<TokenEditResult | undefined> {
    token: TokenResponseV2;
  }

  let { token, resolve, close }: Props = $props();

  // svelte-ignore state_referenced_locally
  let name = $state(token.name);
  // svelte-ignore state_referenced_locally
  let permissions = $state(token.permissions);
  // svelte-ignore state_referenced_locally
  let shockerControl = $state<ShockerControlSettings>(
    structuredClone($state.snapshot(token.shockerControl))
  );
  let submitting = $state(false);

  async function saveChanges(event: SubmitEvent) {
    event.preventDefault();
    submitting = true;
    try {
      await tokensEditTokenV2({
        path: { tokenId: token.id },
        body: { name, permissions, shockerControl },
      });
      toast.success(m.token_toast_edited());
      resolve({ name, permissions, shockerControl });
    } catch (error) {
      await handleApiError(error);
    } finally {
      submitting = false;
    }
  }

  function nameValidation(name: string): ValidationResult {
    if (name.length === 0) {
      return { valid: false, message: m.token_name_required() };
    }

    if (name.length > 64) {
      return { valid: false, message: m.token_name_too_long() };
    }

    return { valid: true };
  }

  let nameValidationResult = $derived(nameValidation(name));
</script>

<div class="flex max-h-[85dvh] flex-col gap-4">
  <div class="min-h-0 space-y-4 overflow-y-auto pr-1">
    <Dialog.Header>
      <Dialog.Title>{m.token_edit_title()}</Dialog.Title>
      <Dialog.Description></Dialog.Description>
    </Dialog.Header>
    <form id="edit-api-token" onsubmit={saveChanges}>
      <TokenEditor bind:name {nameValidationResult} bind:permissions bind:shockerControl />
    </form>
  </div>

  <Dialog.Footer>
    <Button variant="outline" onclick={close} disabled={submitting}>{m.common_cancel()}</Button>
    <Button
      type="submit"
      form="edit-api-token"
      disabled={submitting || !nameValidationResult.valid}
    >
      {m.common_save_changes()}
    </Button>
  </Dialog.Footer>
</div>
