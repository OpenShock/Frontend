<script lang="ts">
  import { Skeleton } from '@openshock/svelte-core/components/ui/skeleton';
  import LoadingSkeleton from '#lib/components/loading/LoadingSkeleton.svelte';
  import ShockerCardSkeleton from '#lib/components/loading/ShockerCardSkeleton.svelte';
</script>

<!-- Mirrors one owner's section. -->
<LoadingSkeleton>
  <div class="bg-muted/40 flex flex-col gap-3 rounded-lg p-2 sm:p-3">
    <div class="flex items-center gap-3 px-1">
      <Skeleton class="size-9 rounded-full" />
      <div class="flex h-11 flex-col justify-center gap-2">
        <Skeleton class="h-5 w-32" />
        <Skeleton class="h-3 w-20" />
      </div>
    </div>
    <div
      class="bg-background/60 flex flex-wrap justify-center gap-3 rounded-md p-2 sm:justify-start"
    >
      {#each { length: 3 }, i (i)}
        <ShockerCardSkeleton />
      {/each}
    </div>
  </div>
</LoadingSkeleton>
