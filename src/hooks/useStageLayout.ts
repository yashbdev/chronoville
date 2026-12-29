import { useLayoutEffect, type RefObject } from 'react';
import { computeStageLayout } from '../components/CityScene/stageLayout';

/**
 * Writes the responsive stage geometry to CSS custom properties on the hero.
 * Runs outside React state so resizing never re-renders the scene.
 */
export function useStageLayout(ref: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;

    const apply = () => {
      const L = computeStageLayout(el.clientWidth, el.clientHeight);
      const s = el.style;
      s.setProperty('--stage-x', `${L.x.toFixed(2)}px`);
      s.setProperty('--stage-y', `${L.y.toFixed(2)}px`);
      s.setProperty('--stage-w', `${L.w.toFixed(2)}px`);
      s.setProperty('--stage-h', `${L.h.toFixed(2)}px`);
      s.setProperty('--head-x', `${L.headX.toFixed(2)}px`);
      s.setProperty('--head-y', `${L.headY.toFixed(2)}px`);
      s.setProperty('--head-w', `${L.headW.toFixed(2)}px`);
      s.setProperty('--head-h', `${L.headH.toFixed(2)}px`);
      el.dataset.compact = String(L.compact);
    };

    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    window.addEventListener('orientationchange', apply);
    return () => {
      ro.disconnect();
      window.removeEventListener('orientationchange', apply);
    };
  }, [ref]);
}
