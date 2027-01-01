<script lang="ts" module>
  export interface DashboardNameResult {
    name: string;
    /** Whether to start from blocks for the offered hub instead of an empty dashboard. */
    starter: boolean;
  }
</script>

<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import type { DialogContentProps } from '@openshock/svelte-core/components/dialog-manager';
  import { Checkbox } from '@openshock/svelte-core/components/ui/checkbox';
  import { Button } from '@openshock/svelte-core/components/ui/button';
  import * as Dialog from '@openshock/svelte-core/components/ui/dialog';
  import { Field, FieldLabel } from '@openshock/svelte-core/components/ui/field';
  import { Input } from '@openshock/svelte-core/components/ui/input';
  import { DASHBOARD_NAME_MAX_LENGTH } from '#lib/state/dashboards-state.svelte.js';

  interface Props extends DialogContentProps<DashboardNameResult | undefined> {
    title: string;
    confirmText: string;
    initialName: string;
    /** Offer to fill the new dashboard with blocks for the hub of this name. */
    starterHubName?: string;
  }

  let { title, confirmText, initialName, starterHubName, resolve, close }: Props = $props();

  const id = $props.id();
  // svelte-ignore state_referenced_locally
  let name = $state(initialName);
  // svelte-ignore state_referenced_locally
  let starter = $state(starterHubName !== undefined);
  const trimmed = $derived(name.trim());
  const canSubmit = $derived(trimmed.length > 0 && trimmed.length <= DASHBOARD_NAME_MAX_LENGTH);

  function submit(event: SubmitEvent) {
    event.preventDefault();
    if (canSubmit) resolve({ name: trimmed, starter });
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
  {#if starterHubName !== undefined}
    <label class="mb-4 flex cursor-pointer items-start gap-3 rounded-md border p-3">
      <Checkbox bind:checked={starter} class="mt-0.5" />
      <span class="flex flex-col gap-0.5">
        <span class="text-sm font-medium">{m.dashboards_starter({ hub: starterHubName })}</span>
        <span class="text-muted-foreground text-xs">{m.dashboards_starter_desc()}</span>
      </span>
    </label>
  {/if}
  <Dialog.Footer>
    <Button type="button" variant="outline" onclick={() => close()}>{m.common_cancel()}</Button>
    <Button type="submit" disabled={!canSubmit}>{confirmText}</Button>
  </Dialog.Footer>
</form>
