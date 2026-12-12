<script lang="ts">
  import { m } from '#lib/paraglide/messages.js';
  import { Label } from '@openshock/svelte-core/components/ui/label';
  import { Slider } from '@openshock/svelte-core/components/ui/slider';
  import {
    AVATAR_MAX_ZOOM,
    cropZoom,
    panCrop,
    zoomCrop,
    type CropRect,
  } from '#lib/utils/avatar-image.js';
  import { trackPointerDrag } from '#lib/utils/pointer-drag.js';

  interface Props {
    src: string;
    /** Natural size of the image at `src`. */
    width: number;
    height: number;
    crop: CropRect;
    disabled?: boolean;
  }

  let { src, width, height, crop = $bindable(), disabled = false }: Props = $props();

  // Distance an arrow key moves the image, in screen pixels.
  const KEY_STEP = 16;
  const WHEEL_ZOOM_RATE = 0.002;

  let viewSize = $state(0);

  // Screen pixels per source pixel.
  const scale = $derived(viewSize / crop.size);
  const zoom = $derived(cropZoom(width, height, crop));

  function pan(dxScreen: number, dyScreen: number) {
    if (disabled || scale === 0) return;
    crop = panCrop(width, height, crop, dxScreen / scale, dyScreen / scale);
  }

  function setZoom(value: number) {
    if (disabled) return;
    crop = zoomCrop(width, height, crop, value);
  }

  function onPointerDown(start: PointerEvent) {
    if (disabled || start.button !== 0) return;
    let lastX = start.clientX;
    let lastY = start.clientY;
    trackPointerDrag(start, (e) => {
      // Dragging the image right shows what is further left in it.
      pan(lastX - e.clientX, lastY - e.clientY);
      lastX = e.clientX;
      lastY = e.clientY;
    });
    (start.currentTarget as HTMLElement).focus();
  }

  function onWheel(e: WheelEvent) {
    e.preventDefault();
    setZoom(zoom * (1 - e.deltaY * WHEEL_ZOOM_RATE));
  }

  function onKeyDown(e: KeyboardEvent) {
    switch (e.key) {
      case 'ArrowLeft':
        pan(-KEY_STEP, 0);
        break;
      case 'ArrowRight':
        pan(KEY_STEP, 0);
        break;
      case 'ArrowUp':
        pan(0, -KEY_STEP);
        break;
      case 'ArrowDown':
        pan(0, KEY_STEP);
        break;
      case '+':
      case '=':
        setZoom(zoom * 1.1);
        break;
      case '-':
        setZoom(zoom / 1.1);
        break;
      default:
        return;
    }
    e.preventDefault();
  }
</script>

<div class="flex w-full flex-col items-center gap-4">
  <!-- The crop area is moved by drag, wheel and arrow keys. -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
  <div
    class={[
      'bg-muted focus-visible:ring-ring/50 relative aspect-square w-full max-w-72 touch-none overflow-hidden rounded-md outline-hidden select-none focus-visible:ring-3',
      disabled ? 'opacity-60' : 'cursor-grab active:cursor-grabbing',
    ]}
    role="group"
    aria-label={m.profile_avatar_crop_area()}
    tabindex="0"
    bind:clientWidth={viewSize}
    onpointerdown={onPointerDown}
    onwheel={onWheel}
    onkeydown={onKeyDown}
  >
    {#if viewSize > 0}
      <img
        {src}
        alt=""
        draggable="false"
        class="pointer-events-none absolute top-0 left-0 max-w-none origin-top-left"
        style:width="{width * scale}px"
        style:height="{height * scale}px"
        style:transform="translate({-crop.x * scale}px, {-crop.y * scale}px)"
      />
    {/if}
    <!-- Dims everything outside the circle the avatar is shown in. -->
    <div
      class="pointer-events-none absolute inset-0 rounded-full shadow-[0_0_0_9999px_rgb(0_0_0/0.55)] ring-1 ring-white/70"
    ></div>
  </div>

  <div class="flex w-full max-w-72 flex-col gap-2">
    <Label id="avatar-zoom-label" class="text-xs">{m.profile_avatar_zoom()}</Label>
    <Slider
      type="single"
      aria-labelledby="avatar-zoom-label"
      min={1}
      max={AVATAR_MAX_ZOOM}
      step={0.01}
      value={zoom}
      onValueChange={setZoom}
      {disabled}
    />
  </div>
</div>
