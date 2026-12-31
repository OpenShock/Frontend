import { sineInOut } from 'svelte/easing';
import { prefersReducedMotion } from 'svelte/motion';
import { type TransitionConfig, fade, slide } from 'svelte/transition';

// Svelte's transitions don't follow the reduced motion setting by themselves.
const duration = (ms: number) => (prefersReducedMotion.current ? 0 : ms);

export const swapOut = (node: Element): TransitionConfig => fade(node, { duration: duration(100) });

/** A part of the settings that only some blocks have. */
export const expand = (node: Element): TransitionConfig =>
  slide(node, { duration: duration(250), easing: sineInOut });

export const appear = (node: Element): TransitionConfig => fade(node, { duration: duration(200) });
