/** Where everything stands. Angles are degrees around the island; 0 faces the arrival view. */
import type { BuildingType } from './architecture';

export const ISLAND_RADIUS = 46;
export const PLAZA_RADIUS = 15;
export const PLAZA_HEIGHT = 1.6;
export const ROAD_RADIUS = 22;
export const RAIL_RADIUS = 41.5;
export const RAIL_HEIGHT = 5.4;

export const polar = (angle: number, radius: number): [number, number] => {
  const a = (angle * Math.PI) / 180;
  return [Math.sin(a) * radius, Math.cos(a) * radius];
};

export type Placement = {
  type: BuildingType;
  x: number;
  y: number;
  z: number;
  ry: number;
  scale: number;
};

/** A building on the outer ring, front facing away from the centre. */
const outer = (type: BuildingType, angle: number, radius = 31.5, scale = 1): Placement => {
  const [x, z] = polar(angle, radius);
  return { type, x, y: 0, z, ry: (angle * Math.PI) / 180, scale };
};

const plaza = (type: BuildingType, x: number, z: number, scale = 1, ry = 0): Placement => ({
  type,
  x,
  y: PLAZA_HEIGHT,
  z,
  ry,
  scale,
});

export type PlaceId =
  | 'spire'
  | 'observatory'
  | 'coffee'
  | 'grocery'
  | 'university'
  | 'company'
  | 'office'
  | 'hospital'
  | 'homes'
  | 'pavilion';

export type Place = {
  id: PlaceId;
  name: string;
  kind: string;
  about: string;
  detail: string;
  buildings: Placement[];
};

export const PLACES: Place[] = [
  {
    id: 'spire',
    name: 'Chrono Spire',
    kind: 'Central glass tower',
    about: 'The tallest point in Chronoville, visible from every street.',
    detail: 'Residents set their clocks by the cyan ring near its crown.',
    buildings: [plaza('spire', -2.5, -1.5)],
  },
  {
    id: 'observatory',
    name: 'Skyglass Observatory',
    kind: 'Observatory dome',
    about: 'A glass dome on a white colonnade, open to anyone after dusk.',
    detail: 'Tara brings her class here on clear evenings.',
    buildings: [plaza('observatory', 7.6, 3.4)],
  },
  {
    id: 'coffee',
    name: 'Corner Coffee',
    kind: 'Shop',
    about: 'Tables on the pavement and the best place to overhear an idea.',
    detail: 'Opens at 07:00.',
    buildings: [outer('coffee', -13)],
  },
  {
    id: 'grocery',
    name: 'Green Basket Grocery',
    kind: 'Shop',
    about: 'Fresh produce under a cyan awning.',
    detail: 'Stocked by growers from the lower gardens.',
    buildings: [outer('grocery', 13)],
  },
  {
    id: 'university',
    name: 'Chronoville University',
    kind: 'University',
    about: 'Columns, a blue dome and evening classes for the whole city.',
    detail: 'Home of the public lecture series.',
    buildings: [outer('university', 45, 32)],
  },
  {
    id: 'company',
    name: 'Northstar Company',
    kind: 'Offices',
    about: 'A glass headquarters where many residents hope to work.',
    detail: 'Its lights stay on late into the night.',
    buildings: [outer('company', 80, 32)],
  },
  {
    id: 'office',
    name: 'Civic Offices',
    kind: 'Offices',
    about: 'Permits, plans and the city archive under a round glass roof.',
    detail: 'Every decision in Chronoville is recorded here.',
    buildings: [outer('office', 108, 31)],
  },
  {
    id: 'hospital',
    name: 'Lakeside Hospital',
    kind: 'Hospital',
    about: 'Round-the-clock care beneath a blue dome.',
    detail: 'The night shift can see the whole railway from the ward windows.',
    buildings: [outer('hospital', 142, 31.5)],
  },
  {
    id: 'pavilion',
    name: 'Market Pavilion',
    kind: 'Shops',
    about: 'An arcade of small stalls and workshops.',
    detail: 'Riya shows new paintings along the arches.',
    buildings: [outer('pavilion', 180, 31)],
  },
  {
    id: 'homes',
    name: 'Lantern Row',
    kind: 'Residential neighbourhood',
    about: 'Houses and villas with curved blue and violet roofs.',
    detail: 'Most of the city’s residents live on this side of the ring road.',
    buildings: [
      outer('villa', 214),
      outer('house', 234, 31, 0.95),
      outer('houseViolet', 251, 33),
      outer('house', 268, 31),
      outer('villa', 288, 32, 0.9),
      outer('houseViolet', 308, 31, 0.95),
      outer('house', 326, 33, 0.9),
    ],
  },
];

/** Skyline towers that are scenery only. */
export const SCENERY: Placement[] = [
  plaza('tower', -10.5, 4, 1),
  plaza('tower', -8, -8.5, 1.15),
  plaza('tower', 5, -9.5, 0.9),
  plaza('pavilion', -1, 10.2, 0.62),
];
