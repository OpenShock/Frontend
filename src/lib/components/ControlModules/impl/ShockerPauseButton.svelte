<script lang="ts" module>
  import { SvelteSet } from 'svelte/reactivity';

  /** Shockers being paused or resumed. Shared, as several cards on a page can be for the same one. */
  const pending = new SvelteSet<string>();
</script>

<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import { shockerPauseShocker } from '#lib/api/index.js';
  import type { ShockerResponse } from '#lib/api/index.js';
  import { Pause, Play } from '@lucide/svelte';
  import { Button } from '@openshock/svelte-core/components/ui/button';
  import { Spinner } from '@openshock/svelte-core/components/ui/spinner';
  import { handleApiError } from '#lib/errorhandling/apiErrorHandling.js';
  import { toast } from 'svelte-sonner';

  interface Props {
    shocker: ShockerResponse;
    /** Runs before the shocker is paused (not when resuming). */
    beforePause?: () => Promise<void>;
  }

  let { shocker, beforePause }: Props = $props();

  const pauseLoading = $derived(pending.has(shocker.id));

  async function togglePause() {
    const { id } = shocker;
    const pause = !shocker.isPaused;
    if (pending.has(id)) return;
    pending.add(id);
    try {
      if (pause) await beforePause?.();
      const result = await shockerPauseShocker({
        path: { shockerId: id },
        body: { pause },
      });
      shocker.isPaused = result.data ?? shocker.isPaused;
      toast.success(shocker.isPaused ? m.shocker_toast_paused() : m.shocker_toast_resumed());
    } catch (error) {
      handleApiError(error);
    } finally {
      pending.delete(id);
    }
  }
</script>

<Button
  variant="ghost"
  size="icon"
  class="relative size-8 p-0"
  onclick={togglePause}
  disabled={pauseLoading}
  title={shocker.isPaused ? m.pause_resume_shocker() : m.pause_pause_shocker()}
  aria-busy={pauseLoading}
>
  <span class="sr-only">
    {shocker.isPaused ? m.pause_resume_shocker() : m.pause_pause_shocker()}
  </span>
  {#if pauseLoading}
    <Spinner class="size-4" />
  {:else if shocker.isPaused}
    <Play class="size-4" />
  {:else}
    <Pause class="size-4" />
  {/if}
</Button>
