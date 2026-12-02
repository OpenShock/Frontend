<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import { shockerSetShockerPermissions } from '#lib/api/index.js';
  import type { ShockerLimits, ShockerPermissions } from '#lib/api/index.js';
  import { Volume2, Waves, Zap } from '@lucide/svelte';
  import { formatDurationSeconds } from '@openshock/svelte-core/utils';
  import { Button } from '@openshock/svelte-core/components/ui/button';
  import * as Card from '@openshock/svelte-core/components/ui/card';
  import { Label } from '@openshock/svelte-core/components/ui/label';
  import { Slider } from '@openshock/svelte-core/components/ui/slider';
  import { Spinner } from '@openshock/svelte-core/components/ui/spinner';
  import { Switch } from '@openshock/svelte-core/components/ui/switch';
  import LiveControlIcon from '#lib/components/svg/LiveControlIcon.svelte';
  import { handleApiError } from '#lib/errorhandling/apiErrorHandling.js';
  import { refreshOwnHubs } from '#lib/state/hubs-state.svelte.js';
  import type { Component } from 'svelte';
  import { toast } from 'svelte-sonner';

  interface Props {
    shockerId: string;
    permissions: ShockerPermissions;
    limits: ShockerLimits;
  }

  let { shockerId, permissions = $bindable(), limits = $bindable() }: Props = $props();

  type PermissionKey = 'shock' | 'vibrate' | 'sound' | 'live';

  const features = [
    { key: 'shock', label: m.control_type_shock(), icon: Zap },
    { key: 'vibrate', label: m.control_type_vibrate(), icon: Waves },
    { key: 'sound', label: m.control_type_sound(), icon: Volume2 },
    { key: 'live', label: m.perm_live_control(), icon: LiveControlIcon },
  ] satisfies { key: PermissionKey; label: string; icon: Component }[];

  const IntensityRange = { min: 0, max: 100, step: 1 } as const;
  // The API accepts up to 65535 ms, but a single control can't run longer than 30 s.
  const DurationRange = { min: 300, max: 30_000, step: 100 } as const;

  // Editing copies; a null limit means uncapped. The slider values are kept separately so
  // toggling a cap off and on again restores the last value.
  let perms = $state(normalisePermissions(permissions));
  let intensityCapped = $state(limits.intensity != null);
  let durationCapped = $state(limits.duration != null);
  let intensity = $state(limits.intensity ?? IntensityRange.max);
  let duration = $state(Math.min(limits.duration ?? DurationRange.max, DurationRange.max));
  let saving = $state(false);

  function normalisePermissions(p: ShockerPermissions): Record<PermissionKey, boolean> {
    return { shock: p.shock, vibrate: p.vibrate, sound: p.sound, live: p.live ?? false };
  }

  let pending = $derived<{ permissions: ShockerPermissions; limits: ShockerLimits }>({
    permissions: { ...perms },
    limits: {
      intensity: intensityCapped ? intensity : null,
      duration: durationCapped ? duration : null,
    },
  });

  let hasChanges = $derived.by(() => {
    const current = normalisePermissions(permissions);
    return (
      features.some(({ key }) => current[key] !== perms[key]) ||
      (limits.intensity ?? null) !== pending.limits.intensity ||
      (limits.duration ?? null) !== pending.limits.duration
    );
  });

  async function save() {
    saving = true;
    try {
      const response = await shockerSetShockerPermissions({
        path: { shockerId },
        body: pending,
      });
      const saved = response.data ?? pending;
      permissions = saved.permissions;
      limits = saved.limits;
      toast.success(m.shocker_limits_toast_updated());
      await refreshOwnHubs();
    } catch (error) {
      handleApiError(error);
    } finally {
      saving = false;
    }
  }
</script>

<Card.Root>
  <Card.Header>
    <Card.Title>{m.shockers_global_limits()}</Card.Title>
    <Card.Description>{m.shocker_limits_desc()}</Card.Description>
  </Card.Header>
  <Card.Content class="flex flex-col gap-6">
    <div class="flex flex-col gap-2">
      <Label>{m.shocker_limits_allowed_controls()}</Label>
      <div class="grid grid-cols-2 gap-2">
        {#each features as { key, label, icon: Icon } (key)}
          <label
            class="border-border/60 flex cursor-pointer items-center justify-between gap-2 rounded-md border px-3 py-2.5 transition-colors"
            class:opacity-60={!perms[key]}
          >
            <span class="flex min-w-0 items-center gap-2">
              <Icon size={16} class="shrink-0" />
              <span class="truncate text-sm font-medium">{label}</span>
            </span>
            <Switch bind:checked={perms[key]} />
          </label>
        {/each}
      </div>
    </div>

    <div class="flex flex-col gap-2">
      <div class="flex items-center justify-between gap-2">
        <Label>{m.control_max_intensity()}</Label>
        <label class="text-muted-foreground flex items-center gap-2 text-xs">
          {m.shocker_limits_cap()}
          <Switch bind:checked={intensityCapped} />
        </label>
      </div>
      <div class="flex items-center gap-3" class:opacity-50={!intensityCapped}>
        <Slider
          type="single"
          bind:value={intensity}
          {...IntensityRange}
          disabled={!intensityCapped}
          class="flex-1"
        />
        <span class="text-muted-foreground w-16 text-right font-mono text-xs">
          {intensityCapped ? `${intensity}%` : m.shocker_limits_uncapped()}
        </span>
      </div>
    </div>

    <div class="flex flex-col gap-2">
      <div class="flex items-center justify-between gap-2">
        <Label>{m.control_max_duration()}</Label>
        <label class="text-muted-foreground flex items-center gap-2 text-xs">
          {m.shocker_limits_cap()}
          <Switch bind:checked={durationCapped} />
        </label>
      </div>
      <div class="flex items-center gap-3" class:opacity-50={!durationCapped}>
        <Slider
          type="single"
          bind:value={duration}
          {...DurationRange}
          disabled={!durationCapped}
          class="flex-1"
        />
        <span class="text-muted-foreground w-16 text-right font-mono text-xs">
          {durationCapped ? formatDurationSeconds(duration / 1000) : m.shocker_limits_uncapped()}
        </span>
      </div>
    </div>
  </Card.Content>
  <Card.Footer>
    <Button disabled={saving || !hasChanges} onclick={save}>
      {#if saving}<Spinner class="size-4" />{/if}
      {m.common_save_changes()}
    </Button>
  </Card.Footer>
</Card.Root>
