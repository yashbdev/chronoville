import { useEffect, type RefObject } from 'react';

/**
 * Runs `frame(dt)` every animation frame, but only while the element is on
 * screen, the tab is visible and motion is not paused. `frame(0)` is called
 * once up front so there is always a still picture.
 */
export function useAmbientLoop(
  ref: RefObject<Element | null>,
  frame: ((dt: number) => void) | null
) {
  useEffect(() => {
    const el = ref.current;
    if (!el || !frame) return;
    let id = 0;
    let last = 0;
    let onScreen = true;
    const tick = (now: number) => {
      frame(last ? Math.min((now - last) / 1000, 0.05) : 0);
      last = now;
      id = requestAnimationFrame(tick);
    };
    const sync = () => {
      const run =
        onScreen && !document.hidden && document.documentElement.dataset.motion !== 'paused';
      if (run && !id) {
        last = 0;
        id = requestAnimationFrame(tick);
      } else if (!run && id) {
        cancelAnimationFrame(id);
        id = 0;
      }
    };
    const io = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      sync();
    });
    io.observe(el);
    const ro = new ResizeObserver(() => frame(0));
    ro.observe(el);
    const mo = new MutationObserver(sync);
    mo.observe(document.documentElement, { attributeFilter: ['data-motion'] });
    document.addEventListener('visibilitychange', sync);
    frame(0);
    sync();
    return () => {
      cancelAnimationFrame(id);
      io.disconnect();
      ro.disconnect();
      mo.disconnect();
      document.removeEventListener('visibilitychange', sync);
    };
  }, [ref, frame]);
}
