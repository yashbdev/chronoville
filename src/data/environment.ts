/**
 * Art-space constants for the hero environment.
 *
 * Every environment layer was extracted from the approved reference artwork
 * and shares one coordinate system (the "art space", 1564 x 969). Positions
 * below are expressed in those units and converted to percentages of the
 * responsive stage at render time, so all layers stay registered.
 */

export const ART = { w: 1564, h: 969 } as const;

/** Where the CHRONOVILLE wordmark sat in the approved composition. */
export const WORDMARK_BOX = { x: 53, y: 190, w: 1470, h: 170 } as const;

export type ArtBox = { x: number; y: number; w: number; h: number };

/** Bounding boxes of the cut-out layers (the plate covers the full art). */
export const LAYER_BOXES = {
  city: { x: 354, y: 216, w: 951, h: 456 },
  foreground: { x: 0, y: 470, w: 1564, h: 499 },
} satisfies Record<string, ArtBox>;

/**
 * Drifting clouds, back to front. Each strip repeats after its own width and is
 * wider than the stage, so its loop has no visible seam. The painted banks start
 * exactly where the approved artwork has them.
 */
export const CLOUDS = {
  far: { y: 340, h: 270, tile: { w: 2900, h: 270 } },
  haze: { y: 326, h: 230, tile: { w: 2048, h: 300 } },
  near: { y: 560, h: 240, tile: { w: 3000, h: 240 } },
  front: { y: 470, h: 300, tile: { w: 2048, h: 360 } },
} as const;

/** The two large, soft clouds that part during the intro, and how far apart they follow. */
export const CURTAIN = { w: 1100, h: 566, y: 340, left: -780, every: 4048 } as const;

/**
 * Elevated railway: the line the train's wheels sit on, traced from the
 * deck in the artwork. Runs from behind the left buildings, along the near
 * deck, around the curve and back along the far deck behind the trees.
 */
export const TRAIN_PATH: ReadonlyArray<readonly [number, number]> = [
  [818, 522],
  [847, 517],
  [917, 506],
  [987, 497],
  [1045, 492],
  [1101, 487],
  [1163, 482],
  [1195, 477],
  [1212, 470],
  [1210, 463],
  [1197, 458],
  [1163, 452],
  [1130, 448],
  [1097, 446],
  [1073, 445],
  [1020, 444],
];

/** Occluders: the train is hidden left of these x positions. */
export const TRAIN_CLIP = { nearMinX: 842, farMinX: 1095 } as const;

export const WATERFALLS: ReadonlyArray<ArtBox> = [
  { x: 592, y: 521, w: 17, h: 68 },
  { x: 625, y: 516, w: 35, h: 86 },
];

export const WATERFALL_MIST: ArtBox = { x: 575, y: 580, w: 110, h: 34 };

/** Warm windows detected in the artwork; r is the glow radius. */
export const WINDOW_LIGHTS: ReadonlyArray<{ x: number; y: number; r: number }> = [
  { x: 869, y: 503, r: 15 },
  { x: 570, y: 479, r: 11 },
  { x: 1152, y: 492, r: 10 },
  { x: 665, y: 488, r: 10 },
  { x: 909, y: 450, r: 8 },
  { x: 678, y: 454, r: 8 },
  { x: 1072, y: 544, r: 8 },
  { x: 937, y: 345, r: 8 },
  { x: 678, y: 472, r: 7 },
  { x: 809, y: 452, r: 6 },
  { x: 586, y: 473, r: 6 },
  { x: 877, y: 528, r: 6 },
  { x: 929, y: 540, r: 6 },
  { x: 1050, y: 388, r: 5 },
  { x: 763, y: 375, r: 5 },
  { x: 612, y: 477, r: 5 },
  { x: 537, y: 487, r: 5 },
  { x: 901, y: 387, r: 5 },
];

/** Convert an art-space box to CSS percentage offsets within the stage. */
export function artBoxStyle(box: ArtBox) {
  return {
    left: `${(box.x / ART.w) * 100}%`,
    top: `${(box.y / ART.h) * 100}%`,
    width: `${(box.w / ART.w) * 100}%`,
    height: `${(box.h / ART.h) * 100}%`,
  };
}
