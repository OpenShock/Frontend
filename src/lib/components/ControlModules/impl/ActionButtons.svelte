<script lang="ts" module>
  import { Volume2, Waves, Zap } from '@lucide/svelte';
  import { buttonVariants } from '@openshock/svelte-core/components/ui/button';
  import { ControlType } from '#lib/signalr/models/ControlType.js';

  const Buttons = [
    { type: ControlType.Sound, Icon: Volume2 },
    { type: ControlType.Vibrate, Icon: Waves },
    { type: ControlType.Shock, Icon: Zap },
  ];

  const buttonClasses = buttonVariants({ variant: 'secondary', size: 'default' });
</script>

<script lang="ts">
  import { controlTypeLabel } from '#lib/i18n/control-type.js';
  import { Spinner } from '@openshock/svelte-core/components/ui/spinner';
  import type { TimeoutHandle } from '#lib/types/WAPI.js';
  import { cn } from '@openshock/svelte-core/utils';
  import { stopAllState } from '#lib/state/stop-all-state.svelte.js';
  import { onDestroy, untrack } from 'svelte';

  interface Props {
    /**
     * Return `false` when the command couldn't be sent, so the button doesn't show it as running, or
     * how many seconds it runs when that differs from `duration`.
     */
    ctrl: (type: ControlType) => number | boolean | void;
    duration: number;
    active?: ControlType | null;
    disabled?: boolean;
    disabledControls?: Partial<Record<ControlType, boolean>>;
  }

  let { ctrl, duration, active, disabled, disabledControls = {} }: Props = $props();

  let selfActive = $state<ControlType | null>(null);
  let timeoutHandle: TimeoutHandle | undefined;
  function trigger(type: ControlType) {
    const stopping = type === selfActive;
    const sent = ctrl(stopping ? ControlType.Stop : type);
    if (sent === false) return;

    clearTimeout(timeoutHandle);
    if (stopping) {
      selfActive = null;
    } else {
      selfActive = type;
      const seconds = typeof sent === 'number' ? sent : duration;
      timeoutHandle = setTimeout(() => (selfActive = null), seconds * 1000);
    }
  }

  const seenStops = untrack(() => stopAllState.count);
  $effect(() => {
    if (stopAllState.count === seenStops) return;
    clearTimeout(timeoutHandle);
    selfActive = null;
  });

  onDestroy(() => clearTimeout(timeoutHandle));
</script>

<div>
  {#each Buttons as { type, Icon } (type)}
    {@const title = controlTypeLabel(type)}
    <!-- A running command can always be stopped, even if its shocker has become unavailable. -->
    {@const isDisabled = type !== selfActive && (disabled || disabledControls[type])}
    <button
      class={cn(buttonClasses, {
        active: type === active || type === selfActive,
      })}
      {title}
      aria-label={title}
      aria-pressed={type === active || type === selfActive}
      onclick={() => trigger(type)}
      disabled={isDisabled}
    >
      {#if type === selfActive}
        <Spinner />
      {:else}
        <Icon />
      {/if}
    </button>
  {/each}
</div>

<style>
  div {
    display: flex;
    width: 100%;
    gap: 8px;
  }

  button {
    flex: 1;
    cursor: pointer;
    border-width: 2px;
  }

  button.active {
    animation: party 0.33s ease-in-out infinite;
  }

  @keyframes party {
    0% {
      border-color: #0dd;
      box-shadow: 0 0 8px #0dd;
    }
    50% {
      border-color: #07d;
      box-shadow: 0 0 8px #07d;
    }
    100% {
      border-color: #0dd;
      box-shadow: 0 0 8px #0dd;
    }
  }
</style>
