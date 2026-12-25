<script lang="ts">
  import * as Tooltip from '@openshock/svelte-core/components/ui/tooltip';
  import { Spinner } from '@openshock/svelte-core/components/ui/spinner';
  import type { Snippet } from 'svelte';

  interface Props {
    active: boolean;
    connecting?: boolean;
    disabled?: boolean;
    label?: string;
    onclick: (event: MouseEvent) => void;
    /** Tooltip content. */
    children: Snippet;
  }

  let { active, connecting = false, disabled = false, label, onclick, children }: Props = $props();
</script>

<Tooltip.Root>
  <Tooltip.Trigger
    {onclick}
    {disabled}
    aria-label={label}
    aria-pressed={active || connecting}
    class="border-border text-muted-foreground hover:border-foreground hover:text-foreground cursor-pointer rounded border bg-transparent px-1.5 py-px text-[10px] font-bold tracking-wider transition-all duration-200
        {active
      ? 'bg-linear-to-r from-[rgb(185,123,255)] to-[#e100ff] bg-clip-text text-transparent [border-image:linear-gradient(to_right,rgb(167,89,255),#e100ff)_1]'
      : ''}
        {connecting ? 'border-muted-foreground text-muted-foreground' : ''}
        {disabled ? 'pointer-events-none opacity-40' : ''}"
  >
    LIVE
    {#if connecting}
      <Spinner class="inline size-3" />
    {/if}
  </Tooltip.Trigger>
  <Tooltip.Content>{@render children()}</Tooltip.Content>
</Tooltip.Root>
