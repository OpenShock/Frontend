<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import type { DialogContentProps } from '@openshock/svelte-core/components/dialog-manager';
  import { Button } from '@openshock/svelte-core/components/ui/button';
  import * as Dialog from '@openshock/svelte-core/components/ui/dialog';
  import { Field, FieldLabel } from '@openshock/svelte-core/components/ui/field';
  import { Input } from '@openshock/svelte-core/components/ui/input';
  import { DASHBOARD_NAME_MAX_LENGTH } from '#lib/state/dashboards-state.svelte.js';

  interface Props extends DialogContentProps<string | undefined> {
    title: string;
    confirmText: string;
    initialName: string;
  }

  let { title, confirmText, initialName, resolve, close }: Props = $props();

  const id = $props.id();
  // svelte-ignore state_referenced_locally
  let name = $state(initialName);
  const trimmed = $derived(name.trim());
  const canSubmit = $derived(trimmed.length > 0 && trimmed.length <= DASHBOARD_NAME_MAX_LENGTH);

  function submit(event: SubmitEvent) {
    event.preventDefault();
    if (canSubmit) resolve(trimmed);
  }
</script>

<form onsubmit={submit}>
  <Dialog.Header>
    <Dialog.Title>{title}</Dialog.Title>
  </Dialog.Header>
  <Field class="gap-2 py-4">
    <FieldLabel for={id}>{m.common_name()}</FieldLabel>
    <Input
      {id}
      bind:value={name}
      placeholder={m.dashboards_name_placeholder()}
      maxlength={DASHBOARD_NAME_MAX_LENGTH}
      autocomplete="off"
    />
  </Field>
  <Dialog.Footer>
    <Button type="button" variant="outline" onclick={() => close()}>{m.common_cancel()}</Button>
    <Button type="submit" disabled={!canSubmit}>{confirmText}</Button>
  </Dialog.Footer>
</form>
