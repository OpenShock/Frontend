<script lang="ts">
  import * as Card from '@openshock/svelte-core/components/ui/card';
  import { Skeleton } from '@openshock/svelte-core/components/ui/skeleton';
  import LoadingSkeleton from './LoadingSkeleton.svelte';

  interface Props {
    cards?: number;
    /** Adds a page title, for pages whose title is part of what is being loaded. */
    header?: boolean;
    label?: string;
    class?: string;
  }

  let { cards = 2, header = false, label, class: className }: Props = $props();
</script>

<!-- For detail and settings pages made of cards holding labelled fields. -->
<LoadingSkeleton {label} class={['flex flex-col gap-6', className]}>
  {#if header}
    <div class="flex flex-col gap-2">
      <Skeleton class="h-9 w-64 max-w-full" />
      <Skeleton class="h-5 w-40" />
    </div>
  {/if}
  {#each { length: cards }, card (card)}
    <Card.Root>
      <Card.Header><Skeleton class="h-5 w-36" /></Card.Header>
      <Card.Content class="grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2">
        {#each { length: 4 }, field (field)}
          <div class="flex flex-col gap-1.5">
            <Skeleton class="h-3 w-20" />
            <Skeleton class="h-5 w-3/4" />
          </div>
        {/each}
      </Card.Content>
    </Card.Root>
  {/each}
</LoadingSkeleton>
