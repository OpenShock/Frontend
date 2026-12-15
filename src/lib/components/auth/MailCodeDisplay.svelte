<script lang="ts">
  import Copy from '@lucide/svelte/icons/copy';
  import { Button } from '@openshock/svelte-core/components/ui/button';
  import { copyToClipboard } from '@openshock/svelte-core/utils';
  import { m } from '#lib/paraglide/messages.js';

  // A mailed code shown on a device other than the one that has to enter it, large enough to read off this screen.
  let { code }: { code: string } = $props();
</script>

<div class="flex items-center justify-center gap-2">
  <output class="bg-muted rounded-md px-4 py-2 font-mono text-2xl font-semibold tracking-widest">
    {code}
  </output>
  <Button
    variant="ghost"
    size="icon"
    aria-label={m.common_copy()}
    onclick={() => copyToClipboard(code, m.common_copied())}
  >
    <Copy />
  </Button>
</div>
