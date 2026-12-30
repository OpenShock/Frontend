<script lang="ts">
  import { Skeleton } from '@openshock/svelte-core/components/ui/skeleton';
  import LoadingSkeleton from './LoadingSkeleton.svelte';

  interface Props {
    rows?: number;
    /** Icon buttons at the end of each row. */
    actions?: number;
    /** For the taller rows that start with a user's avatar. */
    avatar?: boolean;
    label?: string;
  }

  let { rows = 4, actions = 1, avatar = false, label }: Props = $props();
</script>

<!-- Laid out like the real rows, so it wraps at the same widths and nothing moves once they load. -->
<LoadingSkeleton {label} class="@container divide-y rounded-md border">
  {#each { length: rows }, row (row)}
    {#if avatar}
      <div class="flex items-center gap-4 p-2">
        <Skeleton class="size-15 rounded-full" />
        <Skeleton class="h-4 w-28" />
        <Skeleton class="ml-auto size-8" />
      </div>
    {:else}
      <div class="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
        <div class="flex h-6 min-w-0 flex-1 items-center">
          <Skeleton class="h-4 w-40 max-w-full" />
        </div>
        <div
          class="order-last flex h-5 w-full items-center @3xl:order-none @3xl:w-96 @3xl:shrink-0"
        >
          <Skeleton class="h-3.5 w-full" />
        </div>
        <div class="flex gap-1">
          {#each { length: actions }, action (action)}
            <Skeleton class="size-8" />
          {/each}
        </div>
      </div>
    {/if}
  {/each}
</LoadingSkeleton>
