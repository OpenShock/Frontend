<script lang="ts" module>
  // Two groups of four letters and digits, mailed as `ABCD-1234`.
  // The API ignores case and the dash, so only the eight characters are kept here.
  const GROUP_LENGTH = 4;
  export const MAIL_CODE_LENGTH = GROUP_LENGTH * 2;

  /** The eight characters as the API takes them, with the dash put back. */
  export function formatMailCode(code: string): string {
    return `${code.slice(0, GROUP_LENGTH)}-${code.slice(GROUP_LENGTH)}`;
  }
</script>

<script lang="ts">
  import * as InputOTP from '@openshock/svelte-core/components/ui/input-otp';
  import { REGEXP_ONLY_DIGITS_AND_CHARS } from 'bits-ui';

  interface Props {
    value: string;
    label: string;
    invalid?: boolean;
    disabled?: boolean;
    onComplete?: () => void;
  }

  let {
    value = $bindable(''),
    label,
    invalid = false,
    disabled = false,
    onComplete,
  }: Props = $props();
</script>

<InputOTP.Root
  maxlength={MAIL_CODE_LENGTH}
  pattern={REGEXP_ONLY_DIGITS_AND_CHARS}
  pasteTransformer={(text) => text.replace(/[^a-z0-9]/gi, '')}
  bind:value={() => value, (v) => (value = v.toUpperCase())}
  {onComplete}
  {disabled}
  autocomplete="one-time-code"
  aria-label={label}
  aria-invalid={invalid}
  autofocus
>
  {#snippet children({ cells })}
    <InputOTP.Group>
      {#each cells.slice(0, GROUP_LENGTH) as cell, i (i)}
        <InputOTP.Slot {cell} class="font-mono" aria-invalid={invalid} />
      {/each}
    </InputOTP.Group>
    <InputOTP.Separator />
    <InputOTP.Group>
      {#each cells.slice(GROUP_LENGTH) as cell, i (i)}
        <InputOTP.Slot {cell} class="font-mono" aria-invalid={invalid} />
      {/each}
    </InputOTP.Group>
  {/snippet}
</InputOTP.Root>
