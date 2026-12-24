<script lang="ts">
  import { cn } from '@openshock/svelte-core/utils';
  import type { Snippet } from 'svelte';
  import { contentIn } from './transitions';

  interface Props {
    /** Dims the content while newer data replaces all of it. */
    refreshing?: boolean;
    class?: string;
    children: Snippet;
  }

  let { refreshing = false, class: className, children }: Props = $props();
</script>

<!-- Fades in when mounted, so render it only once the data is there. Lays its children out like
     `Container` does, so wrapping part of a page doesn't change it. -->
<div
  {@attach contentIn}
  aria-busy={refreshing}
  class={cn(
    'flex w-full min-w-0 flex-1 flex-col gap-4 transition-opacity duration-200 motion-reduce:transition-none',
    refreshing && 'opacity-60',
    className
  )}
>
  {@render children()}
</div>
