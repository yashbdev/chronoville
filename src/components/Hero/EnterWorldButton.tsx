import { ArrowUpRight } from 'lucide-react';
import { gsap } from 'gsap';
import { useEffect, useRef } from 'react';
import { useMotion } from '../../hooks/useMotion';
import { entrance } from '../../utils/enterSimulation';

/** Primary CTA with a subtle magnetic pull toward the pointer. */
export default function EnterWorldButton() {
  const ref = useRef<HTMLButtonElement>(null);
  const { reduced } = useMotion();

  useEffect(() => {
    const el = ref.current;
    if (!el || reduced || !window.matchMedia('(pointer: fine)').matches) return;
    const xTo = gsap.quickTo(el, 'x', { duration: 0.55, ease: 'power3.out' });
    const yTo = gsap.quickTo(el, 'y', { duration: 0.55, ease: 'power3.out' });
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      xTo((e.clientX - (r.left + r.width / 2)) * 0.16);
      yTo((e.clientY - (r.top + r.height / 2)) * 0.24);
    };
    const onLeave = () => {
      xTo(0);
      yTo(0);
    };
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerleave', onLeave);
    return () => {
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
      gsap.set(el, { clearProps: 'transform' });
    };
  }, [reduced]);

  return (
    <button ref={ref} type="button" className="enter-btn" {...entrance}>
      <span className="enter-btn__surface">
        <span>Enter World</span>
        <ArrowUpRight aria-hidden="true" className="enter-btn__arrow" strokeWidth={2.6} />
      </span>
    </button>
  );
}
