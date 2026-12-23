<script lang="ts">
  import { Skeleton } from '@openshock/svelte-core/components/ui/skeleton';
  import { cn } from '@openshock/svelte-core/utils';

  let { class: className }: { class?: string } = $props();
</script>

<!-- Same measurements as a `ShockerCard` holding a `ClassicControlModule`, so nothing moves once it
     loads. Render inside a `LoadingSkeleton`. -->
<div class={cn('bg-card flex w-80 flex-col overflow-hidden rounded-md border', className)}>
  <div class="border-border/60 flex items-center gap-2 border-b px-3 py-2">
    <div class="flex h-8.5 flex-1 flex-col justify-between py-0.5">
      <Skeleton class="h-3.5 w-32" />
      <Skeleton class="h-3 w-20" />
    </div>
    <Skeleton class="size-8" />
  </div>
  <div class="flex flex-col items-center gap-2 p-2">
    <div class="grid w-full grid-cols-2 place-items-center gap-2">
      <Skeleton class="aspect-square w-full max-w-37.5 rounded-full" />
      <Skeleton class="aspect-square w-full max-w-37.5 rounded-full" />
    </div>
    <div class="flex w-full gap-2">
      {#each { length: 3 }, i (i)}
        <Skeleton class="h-8 flex-1" />
      {/each}
    </div>
  </div>
</div>
