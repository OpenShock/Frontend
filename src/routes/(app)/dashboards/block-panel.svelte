<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import { X } from '@lucide/svelte';
  import { Button } from '@openshock/svelte-core/components/ui/button';
  import type { ShockerCatalog } from '#lib/dashboards/catalog.js';
  import type { Widget, WidgetView } from '#lib/dashboards/layout.js';
  import { appear, swapOut } from './panel-transitions.js';
  import { widgetViews } from './widget-views.js';
  import WidgetConfigForm, { type WidgetConfig } from './widget-config-form.svelte';

  interface Props {
    catalog: ShockerCatalog;
    /** The selected block; without one the panel offers new blocks. */
    widget: Widget | undefined;
    /** Changes whenever the block was changed from elsewhere, i.e. by undo or redo. */
    revision: number;
    onadd: (view: WidgetView) => void;
    onchange: (id: string, config: WidgetConfig) => void;
    /** Deselects the block. Left out in the drawer, which has its own close button. */
    onclose?: () => void;
  }

  let { catalog, widget, revision, onadd, onchange, onclose }: Props = $props();

  let root = $state<HTMLElement>();

  export function focus() {
    root?.focus({ preventScroll: true });
  }
</script>

<!-- Focusable from code: the button that switched the content is gone afterwards. -->
<div bind:this={root} tabindex="-1" class="flex min-h-0 flex-1 flex-col outline-none">
  <div class="relative flex flex-col gap-0.5 border-b p-4 pr-12">
    <h2 class="text-base font-medium">
      {widget ? m.dashboards_block_dialog_edit_title() : m.dashboards_block_dialog_add_title()}
    </h2>
    <p class="text-muted-foreground min-h-10 text-sm">
      {widget ? m.dashboards_block_dialog_desc() : m.dashboards_panel_hint()}
    </p>
    {#if widget && onclose}
      <Button
        variant="ghost"
        size="icon-sm"
        class="absolute top-3 right-3"
        aria-label={m.common_close()}
        title={m.common_close()}
        onclick={() => {
          onclose();
          focus();
        }}
      >
        <X />
      </Button>
    {/if}
  </div>

  <!-- One cell for both the settings and the block types while they swap. The scrollbar has its
       own space, so nothing shifts sideways when it comes and goes. -->
  <div
    class="grid min-h-0 flex-1 [scrollbar-gutter:stable] content-start overflow-x-hidden overflow-y-auto p-4"
  >
    {#key !widget}
      <div class="col-start-1 row-start-1 min-w-0" in:appear out:swapOut>
        {#if widget}
          <WidgetConfigForm
            {catalog}
            {widget}
            version="{widget.id}:{revision}"
            onchange={(config) => onchange(widget.id, config)}
          />
        {:else}
          <div class="grid grid-cols-2 gap-2">
            {#each widgetViews as view (view.value)}
              <button
                type="button"
                class="hover:bg-muted/60 hover:border-primary/60 focus-visible:ring-ring flex cursor-pointer flex-col items-center gap-2 rounded-md border px-2 py-5 text-sm font-medium transition-colors outline-none focus-visible:ring-2"
                onclick={() => {
                  onadd(view.value);
                  focus();
                }}
              >
                <view.Icon class="text-muted-foreground size-6" />
                {view.label()}
              </button>
            {/each}
          </div>
        {/if}
      </div>
    {/key}
  </div>
</div>
