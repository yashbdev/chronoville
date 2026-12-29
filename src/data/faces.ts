/**
 * Photographs of the very models that walk the city, taken in advance: a page full of people opens
 * at once and needs no 3D. `face` fills a small circle, `hero` is head and shoulders.
 */
import type { PersonId } from './people';

const PICTURES = import.meta.glob<string>('../assets/portraits/*.webp', {
  query: '?url',
  import: 'default',
  eager: true,
});

export const SIZES = { face: [160, 160], hero: [480, 600] } as const;
export const pictureOf = (id: PersonId, kind: keyof typeof SIZES) =>
  PICTURES[`../assets/portraits/${id}-${kind}.webp`];
