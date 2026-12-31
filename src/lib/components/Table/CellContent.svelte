<script lang="ts">
  import BreathingDot from '#lib/components/BreathingDot.svelte';
  import { twTextColor, type TwTextColor } from '@openshock/svelte-core/types';
  import { cn } from '@openshock/svelte-core/utils';

  interface Props {
    text: string;
    bold?: true;
    title?: string;
    color?: TwTextColor;
    /** Shows a breathing dot in front, for something that is still going on. */
    active?: boolean;
  }

  let { text, bold, title, color, active }: Props = $props();
</script>

<div
  class={cn('text-xs sm:text-sm', color ? twTextColor[color] : undefined)}
  class:font-medium={bold}
  {title}
>
  {#if active}<BreathingDot />{/if}
  {text}
</div>
