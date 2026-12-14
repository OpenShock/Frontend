<script lang="ts">
  import { PUBLIC_HUB_SIMULATOR_URL } from '$app/env/public';
  import { m } from '#lib/paraglide/messages.js';
  import { registerBreadcrumbs } from '#lib/state/breadcrumbs-state.svelte.js';
  import { Container, EmptyState, PageHeader } from '@openshock/svelte-core/components';
  import { Button } from '@openshock/svelte-core/components/ui/button';
  import * as Card from '@openshock/svelte-core/components/ui/card';
  import { Input } from '@openshock/svelte-core/components/ui/input';
  import { Label } from '@openshock/svelte-core/components/ui/label';
  import * as Select from '@openshock/svelte-core/components/ui/select';
  import { Cpu, Radio } from '@lucide/svelte';
  import { onMount } from 'svelte';

  registerBreadcrumbs(() => [
    { label: m.hubs_title(), href: 'hubs' },
    { label: m.hub_simulator_title(), href: 'hubs/simulator' },
  ]);

  // The virtual hub runs on another origin (esp32sim's embed.html) and talks to this page with
  // postMessage, namespaced 'openshock-sim'. Only messages from that origin and that frame count.
  const NS = 'openshock-sim';
  const simUrl = PUBLIC_HUB_SIMULATOR_URL || null;
  const simOrigin = simUrl ? new URL(simUrl).origin : null;

  // The firmware's rftransmit console command takes these names (serial_console rftransmit.cpp)
  const MODELS = ['caixianlin', 'petrainer', 'petrainer998dr', 'wellturnt330', 'd80'] as const;
  const TYPES = ['vibrate', 'shock', 'sound', 'light', 'stop'] as const;

  type RfCommand = {
    model: string;
    id: number;
    type?: string;
    intensity: number;
    intensityMax: number;
    channel?: number;
    ok: boolean;
  };
  type Received = { id: number; key: string; command: RfCommand; count: number; at: Date };

  let frame = $state<HTMLIFrameElement>();
  let status = $state('starting');
  let received = $state<Received[]>([]);
  let nextId = 0;

  let model = $state<string>('caixianlin');
  let rfId = $state(12345);
  let type = $state<string>('vibrate');
  let intensity = $state(30);
  let durationMs = $state(1000);

  let running = $derived(status === 'running');

  function post(type: string, data: Record<string, unknown> = {}) {
    if (!simOrigin) return;
    frame?.contentWindow?.postMessage({ ns: NS, type, ...data }, simOrigin);
  }

  function onMessage(e: MessageEvent) {
    if (e.origin !== simOrigin || e.source !== frame?.contentWindow) return;
    const msg = e.data as { ns?: string; type?: string; [k: string]: unknown };
    if (msg?.ns !== NS) return;
    switch (msg.type) {
      case 'hello':
        post('hello');
        break;
      case 'ready':
        if (msg.running) status = 'running';
        break;
      case 'status':
        status = String(msg.status);
        break;
      case 'rf': {
        const command = msg.command as RfCommand | null;
        if (!command) break;
        // the firmware repeats a frame for as long as the command lasts: count repeats instead of listing them
        const key = `${command.model}/${command.id}/${command.type}/${command.intensity}`;
        const last = received[0];
        if (last && last.key === key) {
          last.count++;
          last.at = new Date();
        } else {
          received = [{ id: nextId++, key, command, count: 1, at: new Date() }, ...received].slice(
            0,
            50
          );
        }
        break;
      }
    }
  }

  function transmit() {
    const clamp = (v: number, max: number) => Math.max(0, Math.min(max, Math.round(v || 0)));
    const command = {
      model,
      id: clamp(rfId, 65535),
      type,
      intensity: clamp(intensity, 255),
      durationMs: clamp(durationMs, 65535),
    };
    post('serial', { line: `rftransmit ${JSON.stringify(command)}` });
  }

  onMount(() => {
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  });
</script>

<Container>
  <PageHeader title={m.hub_simulator_title()} subtitle={m.hub_simulator_subtitle()} />

  {#if !simUrl}
    <EmptyState
      icon={Cpu}
      title={m.hub_simulator_title()}
      description={m.hub_simulator_unavailable()}
    />
  {:else}
    <div class="grid gap-4 lg:grid-cols-[1fr_320px]">
      <div class="overflow-hidden rounded-lg border">
        <iframe
          bind:this={frame}
          src={simUrl}
          title={m.hub_simulator_title()}
          class="block h-[600px] w-full bg-black"
          sandbox="allow-scripts allow-same-origin"
          referrerpolicy="origin"
          onload={() => post('hello')}
        ></iframe>
      </div>

      <div class="flex flex-col gap-4">
        <Card.Root>
          <Card.Header>
            <Card.Title>{m.hub_simulator_send_title()}</Card.Title>
            <Card.Description>{m.hub_simulator_send_desc()}</Card.Description>
          </Card.Header>
          <Card.Content>
            <form
              class="grid gap-3"
              onsubmit={(e) => {
                e.preventDefault();
                transmit();
              }}
            >
              <div class="grid gap-1.5">
                <Label>{m.hub_simulator_model()}</Label>
                <Select.Root type="single" bind:value={model}>
                  <Select.Trigger class="w-full">{model}</Select.Trigger>
                  <Select.Content>
                    {#each MODELS as option (option)}
                      <Select.Item value={option} label={option}>{option}</Select.Item>
                    {/each}
                  </Select.Content>
                </Select.Root>
              </div>
              <div class="grid grid-cols-2 gap-3">
                <div class="grid gap-1.5">
                  <Label for="sim-rf-id">{m.hub_simulator_rf_id()}</Label>
                  <Input id="sim-rf-id" type="number" min="0" max="65535" bind:value={rfId} />
                </div>
                <div class="grid gap-1.5">
                  <Label>{m.hub_simulator_type()}</Label>
                  <Select.Root type="single" bind:value={type}>
                    <Select.Trigger class="w-full">{type}</Select.Trigger>
                    <Select.Content>
                      {#each TYPES as option (option)}
                        <Select.Item value={option} label={option}>{option}</Select.Item>
                      {/each}
                    </Select.Content>
                  </Select.Root>
                </div>
                <div class="grid gap-1.5">
                  <Label for="sim-intensity">{m.hub_simulator_intensity()}</Label>
                  <Input
                    id="sim-intensity"
                    type="number"
                    min="0"
                    max="100"
                    bind:value={intensity}
                  />
                </div>
                <div class="grid gap-1.5">
                  <Label for="sim-duration">{m.hub_simulator_duration()}</Label>
                  <Input
                    id="sim-duration"
                    type="number"
                    min="300"
                    max="65535"
                    step="100"
                    bind:value={durationMs}
                  />
                </div>
              </div>
              <Button type="submit" disabled={!running}><Radio />{m.hub_simulator_send()}</Button>
              <p class="text-muted-foreground text-xs">{m.hub_simulator_status({ status })}</p>
            </form>
          </Card.Content>
        </Card.Root>

        <Card.Root>
          <Card.Header>
            <Card.Title>{m.hub_simulator_received_title()}</Card.Title>
          </Card.Header>
          <Card.Content>
            {#if received.length === 0}
              <p class="text-muted-foreground text-sm">{m.hub_simulator_received_empty()}</p>
            {:else}
              <ul class="flex max-h-64 flex-col gap-1.5 overflow-auto font-mono text-xs">
                {#each received as r (r.id)}
                  <li class="bg-muted rounded px-2 py-1" class:text-destructive={!r.command.ok}>
                    {r.command.model} #{r.command.id}
                    {r.command.type ?? '?'}
                    {r.command.intensity}/{r.command.intensityMax}
                    {#if r.count > 1}<span class="text-muted-foreground">×{r.count}</span>{/if}
                    {#if !r.command.ok}({m.hub_simulator_bad_check()}){/if}
                  </li>
                {/each}
              </ul>
            {/if}
          </Card.Content>
        </Card.Root>
      </div>
    </div>
  {/if}
</Container>
