import { gsap, ScrollTrigger } from '../utils/gsap';
import { useEffect, useLayoutEffect, type RefObject } from 'react';
import { useMotion } from './useMotion';

/** One-time scroll reveals for `[data-reveal]` and masked `.mask > span` headings. */
export function useReveal(ref: RefObject<HTMLElement | null>) {
  const { reduced } = useMotion();
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root || reduced) return;
    const reveals = new Map<HTMLElement, gsap.core.Tween>();
    // Opacity alone: `visibility: hidden` would take what has not been reached out of the Tab order.
    const show = (e: FocusEvent) => {
      for (const [el, tween] of reveals) if (el.contains(e.target as Node)) tween.progress(1);
    };
    const ctx = gsap.context(() => {
      gsap.utils.toArray<HTMLElement>('[data-reveal]').forEach((el) => {
        const tween = gsap.from(el, {
          opacity: 0,
          y: 36,
          duration: 0.9,
          ease: 'power3.out',
          clearProps: 'all',
          scrollTrigger: { trigger: el, start: 'top 90%', once: true },
        });
        reveals.set(el, tween);
      });
      gsap.utils.toArray<HTMLElement>('[data-mask]').forEach((el) => {
        gsap.from(el.querySelectorAll('.mask > span'), {
          yPercent: 126,
          duration: 1,
          ease: 'expo.out',
          stagger: 0.06,
          clearProps: 'all',
          scrollTrigger: { trigger: el, start: 'top 90%', once: true },
        });
      });
    }, root);
    ScrollTrigger.refresh();
    root.addEventListener('focusin', show);
    return () => {
      root.removeEventListener('focusin', show);
      ctx.revert();
    };
  }, [ref, reduced]);
}

/** Marks a section `.is-offscreen` so its decorative animations stop while unseen. */
export function useOffscreen(ref: RefObject<Element | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => el.classList.toggle('is-offscreen', !entry.isIntersecting),
      { rootMargin: '80px' }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ref]);
}
