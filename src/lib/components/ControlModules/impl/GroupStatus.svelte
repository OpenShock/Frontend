<script lang="ts">
  import type { GroupControl } from '#lib/dashboards/group-control.svelte.js';
  import { m } from '#lib/paraglide/messages.js';

  interface Props {
    group: GroupControl;
    total: number;
  }

  let { group, total }: Props = $props();

  const details = $derived(
    [
      group.pausedCount > 0 && m.dashboards_combined_paused({ count: group.pausedCount }),
      group.offlineCount > 0 && m.dashboards_combined_offline({ count: group.offlineCount }),
      m.dashboards_combined_limits_note(),
    ]
      .filter(Boolean)
      .join(' · ')
  );
</script>

{#if group.connected}
  <span class="text-muted-foreground min-w-0 truncate text-xs" title={details}>
    {m.dashboards_combined_ready({ ready: group.ready.length, total })}
  </span>
{:else}
  <span class="text-destructive min-w-0 truncate text-xs" title={m.dashboards_not_connected()}>
    {m.dashboards_not_connected()}
  </span>
{/if}
