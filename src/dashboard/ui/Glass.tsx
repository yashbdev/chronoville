/**
 * The dashboard's one glass surface. Every browser gets a clear, lightly
 * blurred pane with curved highlights. Where backdrop filters accept SVG
 * (Chromium), the rim also bends the city behind it, like the edge of a lens.
 */
import { useEffect, useId, useRef, useState, type ComponentPropsWithoutRef } from 'react';

const canRefract =
  typeof navigator !== 'undefined' &&
  'userAgentData' in navigator &&
  CSS.supports('backdrop-filter', 'url(#x) blur(1px)');

type Lens = { url: string; w: number; h: number };
const lenses = new Map<string, Promise<string>>();

/** Red and green store how far each pixel near the rim is pushed towards the middle. */
async function drawLens(w: number, h: number, radius: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  // Kept away from the graphics card, which would make the page wait to hand it back.
  const g = c.getContext('2d', { willReadFrequently: true })!;
  const image = g.createImageData(w, h);
  const pixels = image.data;
  // Nothing moves inside the rim: an even grey.
  new Uint32Array(pixels.buffer).fill(0xff808080);
  const r = Math.min(radius, w / 2, h / 2);
  const rim = Math.min(22, h / 2.4);
  const band = Math.max(rim, r);
  const push = (x: number, y: number, right: number, down: number) => {
    const i = (y * w + x) * 4;
    pixels[i] = 128 + right * 127;
    pixels[i + 1] = 128 + down * 127;
  };
  // One corner is worked out and the other three mirror it.
  for (let y = 0; y < h / 2; y++)
    for (let x = 0; x < w / 2 && (x < band || y < band); x++) {
      const qx = r - x - 0.5;
      const qy = r - y - 0.5;
      const out = qx > 0 && qy > 0 ? Math.hypot(qx, qy) : Math.max(qx, qy, 0);
      const depth = r - out - Math.min(Math.max(qx, qy), 0);
      if (depth >= rim) continue;
      const bend = (1 - Math.max(depth, 0) / rim) ** 2;
      let [nx, ny] = qx > qy ? [bend, 0] : [0, bend];
      if (qx > 0 && qy > 0) [nx, ny] = [(qx / out) * bend, (qy / out) * bend];
      push(x, y, nx, ny);
      push(w - 1 - x, y, -nx, ny);
      push(x, h - 1 - y, nx, -ny);
      push(w - 1 - x, h - 1 - y, -nx, -ny);
    }
  g.putImageData(image, 0, 0);
  const blob = await new Promise<Blob | null>((resolve) => c.toBlob(resolve));
  return blob ? URL.createObjectURL(blob) : c.toDataURL();
}

/** Kept once made: only a few sizes ever occur. */
function lensFor(w: number, h: number, radius: number) {
  const key = `${w}x${h}x${radius}`;
  let lens = lenses.get(key);
  if (!lens) lenses.set(key, (lens = drawLens(w, h, radius)));
  return lens;
}

type Props = ComponentPropsWithoutRef<'div'> & {
  as?: 'div' | 'nav' | 'section' | 'aside' | 'header';
  /** Bend the background at the rim. For small surfaces only: it is the costly part. */
  lens?: boolean;
};

export default function Glass({
  as: Tag = 'div',
  lens = false,
  className = '',
  style,
  children,
  ...rest
}: Props) {
  const id = useId().replace(/[^a-z0-9]/gi, '');
  const ref = useRef<HTMLDivElement>(null);
  const [shape, setShape] = useState<Lens | null>(null);
  const active = lens && canRefract;

  useEffect(() => {
    const el = ref.current;
    if (!active || !el) return;
    let timer = 0;
    let gone = false;
    const measure = async () => {
      const w = Math.round(el.offsetWidth);
      const h = Math.round(el.offsetHeight);
      if (!w || !h) return;
      const url = await lensFor(w, h, parseFloat(getComputedStyle(el).borderRadius) || 0);
      if (!gone) setShape({ url, w, h });
    };
    // Redraw once a size change has settled, not on every step of it.
    const watch = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = window.setTimeout(() => void measure(), 120);
    });
    watch.observe(el);
    return () => {
      gone = true;
      clearTimeout(timer);
      watch.disconnect();
    };
  }, [active]);

  const bend = active && shape;
  return (
    <Tag
      ref={ref}
      className={`glass ${className}`}
      style={bend ? { ...style, backdropFilter: `blur(1.5px) url(#${id}) var(--clear)` } : style}
      {...rest}
    >
      {bend && (
        <svg className="glass__lens" aria-hidden="true">
          <filter
            id={id}
            x="0"
            y="0"
            width={shape.w}
            height={shape.h}
            filterUnits="userSpaceOnUse"
            colorInterpolationFilters="sRGB"
          >
            <feImage
              href={shape.url}
              x="0"
              y="0"
              width={shape.w}
              height={shape.h}
              preserveAspectRatio="none"
              result="rim"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="rim"
              scale="58"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
        </svg>
      )}
      {children}
    </Tag>
  );
}
