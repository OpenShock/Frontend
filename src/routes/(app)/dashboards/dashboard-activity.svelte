<script lang="ts">
  import { resolve } from '$app/paths';
  import BreathingDot from '#lib/components/BreathingDot.svelte';
  import ControlActivityFeed from '#lib/components/ControlActivityFeed.svelte';
  import { m } from '#lib/paraglide/messages.js';

  interface Props {
    /** Own shockers to show activity of. */
    shockerIds: string[];
    /** These are all of the user's shockers, so there is nothing to filter by. */
    all: boolean;
  }

  let { shockerIds, all }: Props = $props();

  // Compared by value: refreshing the hubs builds new arrays with the same shockers.
  const filter = $derived(all ? '' : shockerIds.join(','));
</script>

{#key filter}
  <ControlActivityFeed shockerIds={filter ? filter.split(',') : undefined}>
    {#snippet children(running, content)}
      <div class="flex flex-col gap-2 p-3">
        <div class="text-muted-foreground flex items-center gap-2 text-xs">
          {#if running}
            <BreathingDot />
          {/if}
          <span class="min-w-0 flex-1 truncate">
            {running ? m.home_control_active() : m.home_control_last()}
          </span>
          <a
            href={resolve(filter ? `shockers/logs?shockerId=${filter}` : 'shockers/logs')}
            class="hover:text-foreground shrink-0 underline-offset-4 hover:underline"
          >
            {m.home_control_all()}
          </a>
        </div>
        {@render content()}
      </div>
    {/snippet}
  </ControlActivityFeed>
{/key}
