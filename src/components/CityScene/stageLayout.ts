import { ART, WORDMARK_BOX } from '../../data/environment';

export type StageLayout = {
  /** Stage (art) position and size in px, relative to the hero. */
  x: number;
  y: number;
  w: number;
  h: number;
  scale: number;
  /** Wordmark box in px, relative to the hero. */
  headX: number;
  headY: number;
  headW: number;
  headH: number;
  compact: boolean;
};

const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);

/**
 * Fits the art stage to the hero like `object-fit: cover`, while keeping the
 * wordmark at ~93.5% of the hero width and aligning the art so the tallest
 * buildings rise in front of the letters exactly as in the reference.
 */
export function computeStageLayout(W: number, H: number): StageLayout {
  const compact = W < 768;
  // Extra overscan so parallax never reveals the stage edges.
  const margin = compact ? 12 : 26;

  const headW = W * (W < 640 ? 0.92 : 0.935);
  const headH = (headW * WORDMARK_BOX.h) / WORDMARK_BOX.w;
  const headScale = headW / WORDMARK_BOX.w;

  const cover = Math.max((W + margin * 2) / ART.w, (H + margin * 2) / ART.h);
  const scale = Math.max(cover, headScale);
  const w = ART.w * scale;
  const h = ART.h * scale;

  // Portrait screens zoom past the wordmark scale: center on the tower + dome.
  const focalX = scale > headScale * 1.06 ? 850 : WORDMARK_BOX.x + WORDMARK_BOX.w / 2;
  const x = clamp(W / 2 - focalX * scale, W + margin - w, -margin);

  // Space reserved above the wordmark for the navigation and "Welcome to".
  const minTop = Math.max(W * 0.112, 84);
  const desiredTop = Math.max(H * 0.196, minTop);
  // Art row the wordmark's baseline locks to. At the reference scale the
  // letters sit low so the tower and dome rise through them; when the art is
  // zoomed past the wordmark (portrait screens) the baseline moves up so only
  // the slim spire crosses the letters and the full name stays readable.
  const zoom = scale / headScale;
  const t = clamp((zoom - 1.06) / 0.5, 0, 1);
  const anchor = WORDMARK_BOX.y + WORDMARK_BOX.h - t * 68;
  const y = clamp(desiredTop + headH - anchor * scale, H + margin - h, -margin);

  const headY = Math.max(y + anchor * scale - headH, minTop);

  return { x, y, w, h, scale, headX: (W - headW) / 2, headY, headW, headH, compact };
}
