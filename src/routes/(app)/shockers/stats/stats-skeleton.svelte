<script lang="ts">
  import * as Card from '@openshock/svelte-core/components/ui/card';
  import { Skeleton } from '@openshock/svelte-core/components/ui/skeleton';
  import LoadingSkeleton from '#lib/components/loading/LoadingSkeleton.svelte';
</script>

<!-- Mirrors the "received" tab, which is the one shown first. -->
<LoadingSkeleton class="flex flex-col gap-6">
  <Skeleton class="h-8 w-48" />
  <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
    {#each { length: 3 }, i (i)}
      <Card.Root class="gap-2 py-4">
        <Card.Header class="px-4"><Skeleton class="h-5 w-20" /></Card.Header>
        <Card.Content class="flex flex-col gap-3 px-4">
          <Skeleton class="h-9 w-28" />
          <Skeleton class="h-8 w-full" />
        </Card.Content>
      </Card.Root>
    {/each}
  </div>
  <Card.Root class="gap-2 py-4">
    <Card.Header class="px-4"><Skeleton class="h-7 w-32" /></Card.Header>
    <Card.Content class="px-4"><Skeleton class="h-64 w-full" /></Card.Content>
  </Card.Root>
  <div class="grid grid-cols-1 gap-6 xl:grid-cols-2">
    {#each { length: 2 }, i (i)}
      <Card.Root class="gap-2 py-4">
        <Card.Header class="px-4"><Skeleton class="h-5 w-28" /></Card.Header>
        <Card.Content class="px-4"><Skeleton class="h-32 w-full" /></Card.Content>
      </Card.Root>
    {/each}
  </div>
</LoadingSkeleton>
