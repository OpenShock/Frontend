<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import type { PublicShareDevice } from '#lib/api/index.js';
  import SharedShocker from './SharedShocker.svelte';

  interface Props {
    shareId: string;
    device: PublicShareDevice;
    onShockerRemoved?: (shockerId: string) => void;
  }

  let { shareId, device = $bindable(), onShockerRemoved }: Props = $props();
</script>

<section class="flex w-full flex-col gap-3">
  <div class="flex items-center gap-2">
    <h3 class="text-lg font-semibold">{device.name}</h3>
    <span class="text-muted-foreground text-xs">
      {m.shockers_count({ count: device.shockers.length })}
    </span>
  </div>
  <div class="grid w-full grid-cols-[repeat(auto-fill,minmax(20rem,1fr))] gap-4">
    {#each device.shockers ?? [] as shocker, i (shocker.id)}
      <SharedShocker {shareId} bind:shocker={device.shockers[i]} onRemoved={onShockerRemoved} />
    {/each}
  </div>
</section>
