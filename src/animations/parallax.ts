/**
 * Multi-layer pointer parallax. Elements opt in with `data-depth="<px>"`,
 * the maximum horizontal travel for that layer. Movement is interpolated
 * and the loop sleeps once it settles, so idle pages cost nothing.
 */
export function createParallax(root: HTMLElement, { intensity = 1 }: { intensity?: number } = {}) {
  const layers = Array.from(root.querySelectorAll<HTMLElement>('[data-depth]')).map((el) => ({
    el,
    depth: Number(el.dataset.depth) || 0,
  }));

  let targetX = 0;
  let targetY = 0;
  let x = 0;
  let y = 0;
  let frame = 0;
  let enabled = true;
  let k = intensity;

  const render = () => {
    for (const { el, depth } of layers) {
      el.style.transform = `translate3d(${(-x * depth * k).toFixed(2)}px, ${(-y * depth * k * 0.55).toFixed(2)}px, 0)`;
    }
  };

  const tick = () => {
    x += (targetX - x) * 0.065;
    y += (targetY - y) * 0.065;
    render();
    if (Math.abs(targetX - x) < 0.0005 && Math.abs(targetY - y) < 0.0005) {
      frame = 0;
      return;
    }
    frame = requestAnimationFrame(tick);
  };

  const wake = () => {
    if (!frame) frame = requestAnimationFrame(tick);
  };

  const onMove = (e: PointerEvent) => {
    if (!enabled || e.pointerType !== 'mouse') return;
    const r = root.getBoundingClientRect();
    targetX = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width - 0.5) * 2));
    targetY = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height - 0.5) * 2));
    wake();
  };

  const onLeave = () => {
    targetX = 0;
    targetY = 0;
    wake();
  };

  root.addEventListener('pointermove', onMove, { passive: true });
  root.addEventListener('pointerleave', onLeave);

  return {
    setEnabled(next: boolean) {
      enabled = next;
      if (!next) onLeave();
    },
    setIntensity(next: number) {
      k = next;
      wake();
    },
    destroy() {
      cancelAnimationFrame(frame);
      root.removeEventListener('pointermove', onMove);
      root.removeEventListener('pointerleave', onLeave);
      for (const { el } of layers) el.style.transform = '';
    },
  };
}
