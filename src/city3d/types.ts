import type { ResidentId } from '@/data/residents';
import type { PlaceId } from './layout';

export type Selection =
  { kind: 'place'; id: PlaceId } | { kind: 'resident'; id: ResidentId } | null;

/** Camera actions the on-screen controls can ask for. */
export type CameraApi = {
  reset: () => void;
  zoom: (factor: number) => void;
  rotate: (radians: number) => void;
};
