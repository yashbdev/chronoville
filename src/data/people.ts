/** Everyone who can live in the simulation: the ten residents, and the people who may move in later. */
import { RESIDENTS, type Resident, type ResidentId } from './residents';

export { RESIDENTS };
export type NewcomerId = 'noor' | 'leo' | 'zoya' | 'omar';
/** Someone's lasting name in saves, transactions and relationships. Never given to anyone else. */
export type PersonId = ResidentId | NewcomerId;
export type Person = Omit<Resident, 'id'> & { id: PersonId };
export type Newcomer = Person & {
  id: NewcomerId;
  employer: string;
  /** Why they are coming, for the visitor who lets them a flat. */
  about: string;
};

const routine = (...parts: [string, string, string, string, string, string]) =>
  (['07:00', '09:00', '12:30', '15:00', '18:30', '22:00'] as const).map(
    (time, i) => [time, parts[i]] as const
  );

/** Fictional adults who can move into an empty flat. Their order gives them their numbers. */
export const NEWCOMERS: ReadonlyArray<Newcomer> = [
  {
    id: 'noor',
    name: 'Noor',
    age: 31,
    occupation: 'Nurse',
    employer: 'Chronoville Hospital',
    about: 'Joins the wards at Lakeside Hospital.',
    personality: 'Steady, kind, quick to laugh',
    activity: 'Unpacking boxes',
    mood: 'Hopeful',
    income: 44_000,
    savings: 90_000,
    happiness: 66,
    energy: 70,
    employed: true,
    education: false,
    healthcare: true,
    visits: 1,
    goal: 'Run a health class for the whole neighbourhood.',
    memory: 'Saw Chronoville’s waterfalls from the metro and stayed on for one more look.',
    relationships: [
      ['meera', 'Colleague on the wards'],
      ['ishaan', 'Old classmate'],
    ],
    routine: routine(
      'Slow breakfast at home',
      'Morning ward round',
      'Lunch at the fountain',
      'Afternoon on the wards',
      'Tea at Corner Coffee',
      'Sleeping at home'
    ),
    look: { skin: '#c98f68', hair: '#2a1a1c', style: 'long', top: '#3f9f8f' },
  },
  {
    id: 'leo',
    name: 'Leo',
    age: 27,
    occupation: 'Civil Engineer',
    employer: 'Civic Offices',
    about: 'Checks bridges and roads for the Civic Offices.',
    personality: 'Methodical, sporty, easy-going',
    activity: 'Unpacking boxes',
    mood: 'Curious',
    income: 58_000,
    savings: 120_000,
    happiness: 63,
    energy: 80,
    employed: true,
    education: false,
    healthcare: false,
    visits: 1,
    goal: 'Design a footbridge over the falls.',
    memory: 'Counted every arch of the metro viaduct on the way in.',
    relationships: [
      ['arjun', 'Works on the same plans'],
      ['tara', 'Weekend runs'],
    ],
    routine: routine(
      'Run through the garden',
      'Inspecting plans at the Civic Offices',
      'Lunch at Corner Coffee',
      'Writing bridge reports',
      'Evening by the fountain',
      'Sleeping at home'
    ),
    look: { skin: '#d6a07a', hair: '#3a2418', style: 'short', top: '#d97b3f' },
  },
  {
    id: 'zoya',
    name: 'Zoya',
    age: 23,
    occupation: 'Baker',
    employer: 'Corner Coffee',
    about: 'Bakes the morning bread for Corner Coffee.',
    personality: 'Playful, precise, generous',
    activity: 'Unpacking boxes',
    mood: 'Excited',
    income: 26_000,
    savings: 34_000,
    happiness: 68,
    energy: 74,
    employed: true,
    education: false,
    healthcare: false,
    visits: 2,
    goal: 'Open a bakery of my own.',
    memory: 'Won a village fair with a cardamom loaf.',
    relationships: [
      ['dev', 'Works in his kitchen'],
      ['riya', 'Painting friend'],
    ],
    routine: routine(
      'Baking the first loaves',
      'Morning in the kitchen',
      'Lunch at the fountain',
      'Trying recipes at home',
      'Evening in the Falls Garden',
      'Sleeping at home'
    ),
    look: { skin: '#dfa886', hair: '#4a2a20', style: 'bun', top: '#e8b84a' },
  },
  {
    id: 'omar',
    name: 'Omar',
    age: 38,
    occupation: 'Lecturer',
    employer: 'Chronoville University',
    about: 'Teaches physics at Chronoville University.',
    personality: 'Thoughtful, dry-humoured, patient',
    activity: 'Unpacking boxes',
    mood: 'Calm',
    income: 61_000,
    savings: 160_000,
    happiness: 64,
    energy: 68,
    employed: true,
    education: true,
    healthcare: false,
    visits: 1,
    goal: 'Write a physics book that anyone can enjoy.',
    memory: 'Marked exam papers on the metro all the way here.',
    relationships: [
      ['ishaan', 'Colleague'],
      ['anaya', 'Teaches her physics'],
    ],
    routine: routine(
      'Preparing lectures at home',
      'Teaching physics',
      'Lunch from Green Basket',
      'Seminars and office hours',
      'Evening walk round the square',
      'Sleeping at home'
    ),
    look: { skin: '#b57f59', hair: '#2b2622', style: 'short', top: '#5b6b8c', extra: 'beard' },
  },
];

/** The founders, then everyone who may join them. Their places in this list never change. */
export const PEOPLE: ReadonlyArray<Person> = [...RESIDENTS, ...NEWCOMERS];
const known = new Map(PEOPLE.map((p, i) => [p.id, { person: p, number: i }]));
export const personById = (id: PersonId) => known.get(id)!.person;
/** Counted from zero and the same for good, whoever else lives in the city. */
export const numberOf = (id: PersonId) => known.get(id)!.number;
export const newcomerById = (id: PersonId) => NEWCOMERS.find((p) => p.id === id);
