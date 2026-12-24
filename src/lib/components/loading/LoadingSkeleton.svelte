<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import { cn } from '@openshock/svelte-core/utils';
  import type { Snippet } from 'svelte';
  import type { ClassValue } from 'svelte/elements';
  import { skeletonOut } from './transitions';

  interface Props {
    /** Announced to screen readers, the placeholder shapes themselves are hidden from them. */
    label?: string;
    class?: ClassValue;
    children: Snippet;
  }

  let { label = m.common_loading(), class: className, children }: Props = $props();
</script>

<!-- Appears after a short delay, so a fast response doesn't flash placeholders. Render it directly in
     the `{#if}` that swaps it for `LoadedContent`, an extra block in between skips the fade out. -->
<div
  role="status"
  data-loading-skeleton
  out:skeletonOut
  class="animate-in fade-in fill-mode-backwards w-full min-w-0 delay-150 duration-200 motion-reduce:animate-none"
>
  <span class="sr-only">{label}</span>
  <div aria-hidden="true" class={cn('w-full', className)}>
    {@render children()}
  </div>
</div>
