<script lang="ts">
  import { resolve } from '$app/paths';
  import BreathingDot from '#lib/components/BreathingDot.svelte';
  import ControlActivityFeed from '#lib/components/ControlActivityFeed.svelte';
  import { m } from '#lib/paraglide/messages.js';
  import * as Card from '@openshock/svelte-core/components/ui/card';
</script>

<ControlActivityFeed>
  {#snippet children(running, content)}
    <Card.Root>
      <Card.Header class="flex flex-row items-center justify-between pb-2">
        <Card.Title class="flex items-center gap-2 text-sm font-medium">
          {#if running}
            <BreathingDot />
          {/if}
          {running ? m.home_control_active() : m.home_control_last()}
        </Card.Title>
        <a
          href={resolve('shockers/logs')}
          class="text-muted-foreground hover:text-foreground text-xs underline-offset-4 hover:underline"
        >
          {m.home_control_all()}
        </a>
      </Card.Header>
      <Card.Content class="flex flex-col gap-3">
        {@render content()}
      </Card.Content>
    </Card.Root>
  {/snippet}
</ControlActivityFeed>
