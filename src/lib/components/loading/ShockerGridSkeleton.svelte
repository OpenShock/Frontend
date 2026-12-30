<script lang="ts">
  import LoadingSkeleton from './LoadingSkeleton.svelte';
  import ShockerCardSkeleton from './ShockerCardSkeleton.svelte';

  interface Props {
    cards?: number;
    label?: string;
  }

  let { cards = 4, label }: Props = $props();
</script>

<LoadingSkeleton {label} class="grid grid-cols-[repeat(auto-fill,minmax(20rem,1fr))] gap-4">
  {#each { length: cards }, i (i)}
    <ShockerCardSkeleton class="w-full" />
  {/each}
</LoadingSkeleton>
