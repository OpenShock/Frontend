import type { TransitionConfig } from 'svelte/transition';

const FADE_MS = 200;
const SKELETON_ATTRIBUTE = 'data-loading-skeleton';

const currentOpacity = (node: Element) => Number(getComputedStyle(node).opacity);

const prefersReducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Rendering heavy content can take longer than the fade, which would then be over before the first
 * frame. Holding it until that frame makes sure it is seen.
 */
function fadeFromNextFrame(node: Element, keyframes: Keyframe[]): Animation {
  const animation = node.animate(keyframes, { duration: FADE_MS, fill: 'backwards' });
  animation.pause();
  requestAnimationFrame(() => {
    // Cancelled in the meantime.
    if (animation.playState === 'paused') animation.play();
  });
  return animation;
}

/**
 * Fades a skeleton out on top of the content that replaces it. The skeleton stops taking up space
 * right away, so the content is already in its final position underneath.
 */
export function skeletonOut(node: HTMLElement): TransitionConfig {
  // Below 1 when the data arrived while the skeleton was still fading in.
  const opacity = currentOpacity(node);
  if (opacity === 0 || prefersReducedMotion()) return { duration: 0 };

  const gap = node.parentElement ? parseFloat(getComputedStyle(node.parentElement).rowGap) || 0 : 0;
  const style = node.getAttribute('style') ?? '';
  const marginBottom = -(node.offsetHeight + gap);

  // `transition: none` because the skeleton's `duration-*` and `delay-*` classes would otherwise
  // animate these styles too.
  node.style.cssText = `${style}; animation: none; transition: none; opacity: 0; position: relative; z-index: 1; margin-bottom: ${marginBottom}px`;
  const fade = fadeFromNextFrame(node, [{ opacity }, { opacity: 0 }]);

  let leaving = false;
  return {
    // Only keeps the element around. Longer than the fade because a slow render uses up part of it,
    // by then the skeleton is invisible and takes up no space.
    duration: FADE_MS * 3,
    tick: (t) => {
      if (t < 1) {
        leaving = true;
      } else if (leaving) {
        // Loading started again, so the skeleton stays.
        fade.cancel();
        node.style.cssText = style;
      }
    },
  };
}

/**
 * Fades loaded content in, starting from the opacity of the skeleton it replaces so that there is
 * never a moment with neither of them visible.
 */
export function contentIn(node: HTMLElement): void {
  if (prefersReducedMotion()) return;

  const skeleton = node.parentElement?.querySelector(`:scope > [${SKELETON_ATTRIBUTE}]`);
  const from = skeleton ? currentOpacity(skeleton) : 0;
  if (from < 1) fadeFromNextFrame(node, [{ opacity: from, offset: 0 }]);
}
