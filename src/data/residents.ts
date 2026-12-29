/** The ten fictional adult residents used everywhere in the demo. Money is monthly, in rupees. */
export type ResidentId =
  'aarav' | 'meera' | 'kabir' | 'anaya' | 'arjun' | 'riya' | 'vikram' | 'ishaan' | 'tara' | 'dev';

export type Look = {
  skin: string;
  hair: string;
  style: 'short' | 'long' | 'bun' | 'curly' | 'side';
  top: string;
  extra?: 'glasses' | 'beard' | 'cap';
};

export type Resident = {
  id: ResidentId;
  name: string;
  age: number;
  occupation: string;
  personality: string;
  activity: string;
  mood: string;
  income: number;
  savings: number;
  happiness: number;
  energy: number;
  employed: boolean;
  education: boolean;
  healthcare: boolean;
  /** Visits to local businesses per week. */
  visits: number;
  goal: string;
  memory: string;
  relationships: ReadonlyArray<readonly [ResidentId, string]>;
  routine: ReadonlyArray<readonly [string, string]>;
  look: Look;
};

const routine = (a: string, b: string, c: string, d: string, e: string, f: string) =>
  [
    ['07:00', a],
    ['09:00', b],
    ['12:30', c],
    ['15:00', d],
    ['18:30', e],
    ['22:00', f],
  ] as const;

export const RESIDENTS: ReadonlyArray<Resident> = [
  {
    id: 'aarav',
    name: 'Aarav',
    age: 24,
    occupation: 'Software Engineer',
    personality: 'Curious, restless, optimistic',
    activity: 'Sketching an app idea at the coffee shop',
    mood: 'Hopeful',
    income: 32000,
    savings: 58000,
    happiness: 64,
    energy: 78,
    employed: false,
    education: true,
    healthcare: false,
    visits: 5,
    goal: 'Build a successful startup.',
    memory: 'Pitched an idea to Vikram and got honest feedback.',
    relationships: [
      ['vikram', 'Mentor'],
      ['anaya', 'Study partner'],
      ['dev', 'Flatmate'],
    ],
    routine: routine(
      'Morning run by the gardens',
      'Freelance coding',
      'Lunch at Dev’s kitchen',
      'Working on the startup prototype',
      'Coffee with Anaya',
      'Reads product blogs, then sleeps'
    ),
    look: { skin: '#c98e68', hair: '#1d1430', style: 'side', top: '#3269ed' },
  },
  {
    id: 'meera',
    name: 'Meera',
    age: 28,
    occupation: 'Doctor',
    personality: 'Calm, precise, deeply caring',
    activity: 'Finishing morning rounds',
    mood: 'Focused',
    income: 92000,
    savings: 410000,
    happiness: 70,
    energy: 62,
    employed: true,
    education: true,
    healthcare: true,
    visits: 3,
    goal: 'Open her own clinic.',
    memory: 'Treated a neighbour’s child late at night.',
    relationships: [
      ['tara', 'Close friend'],
      ['arjun', 'Planning a clinic design'],
      ['ishaan', 'Neighbour'],
    ],
    routine: routine(
      'Tea and patient notes',
      'Hospital rounds',
      'Quick lunch with Tara',
      'Outpatient consultations',
      'Walks home through the park',
      'Plans her clinic budget'
    ),
    look: { skin: '#e0ab86', hair: '#2b1a22', style: 'bun', top: '#f4f7ff' },
  },
  {
    id: 'kabir',
    name: 'Kabir',
    age: 35,
    occupation: 'Shopkeeper',
    personality: 'Warm, practical, talkative',
    activity: 'Restocking the grocery shelves',
    mood: 'Steady',
    income: 41000,
    savings: 130000,
    happiness: 66,
    energy: 70,
    employed: true,
    education: false,
    healthcare: true,
    visits: 4,
    goal: 'Expand his business.',
    memory: 'A regular asked for home delivery for the first time.',
    relationships: [
      ['dev', 'Supplier partner'],
      ['vikram', 'Business advice'],
      ['riya', 'Regular customer'],
    ],
    routine: routine(
      'Receives vegetable delivery',
      'Opens the grocery store',
      'Lunch behind the counter',
      'Balances the accounts',
      'Evening rush',
      'Closes up and calls family'
    ),
    look: { skin: '#b97c56', hair: '#19121c', style: 'short', top: '#2fbf9b', extra: 'beard' },
  },
  {
    id: 'anaya',
    name: 'Anaya',
    age: 21,
    occupation: 'University Student',
    personality: 'Bright, determined, inquisitive',
    activity: 'Revising for a physics test',
    mood: 'Curious',
    income: 8000,
    savings: 21000,
    happiness: 68,
    energy: 84,
    employed: false,
    education: true,
    healthcare: false,
    visits: 6,
    goal: 'Become a scientist.',
    memory: 'Saw Saturn through a borrowed telescope.',
    relationships: [
      ['ishaan', 'Teacher'],
      ['aarav', 'Study partner'],
      ['riya', 'Friend'],
    ],
    routine: routine(
      'Reviews flashcards',
      'Lectures at the university',
      'Canteen with friends',
      'Lab practice',
      'Stargazing club',
      'Journals one new question'
    ),
    look: { skin: '#d59a74', hair: '#24152b', style: 'long', top: '#8650f7', extra: 'glasses' },
  },
  {
    id: 'arjun',
    name: 'Arjun',
    age: 32,
    occupation: 'Architect',
    personality: 'Thoughtful, imaginative, patient',
    activity: 'Drafting a rooftop garden plan',
    mood: 'Inspired',
    income: 78000,
    savings: 295000,
    happiness: 69,
    energy: 66,
    employed: true,
    education: false,
    healthcare: true,
    visits: 3,
    goal: 'Design sustainable buildings.',
    memory: 'Planted the first tree of a street he designed.',
    relationships: [
      ['meera', 'Designing her clinic'],
      ['vikram', 'Client'],
      ['tara', 'Interview subject'],
    ],
    routine: routine(
      'Sketches on the balcony',
      'Site visit',
      'Lunch at the coffee shop',
      'Drafting at the studio',
      'Cycles along the railway',
      'Refines models'
    ),
    look: { skin: '#c78a63', hair: '#22172a', style: 'curly', top: '#ffb46b' },
  },
  {
    id: 'riya',
    name: 'Riya',
    age: 26,
    occupation: 'Artist',
    personality: 'Expressive, sensitive, bold',
    activity: 'Painting a mural on Garden Street',
    mood: 'Dreamy',
    income: 24000,
    savings: 36000,
    happiness: 63,
    energy: 73,
    employed: false,
    education: false,
    healthcare: false,
    visits: 5,
    goal: 'Open an art gallery.',
    memory: 'Sold a sunset painting to a stranger.',
    relationships: [
      ['tara', 'Collaborator'],
      ['anaya', 'Friend'],
      ['kabir', 'Painted his shopfront'],
    ],
    routine: routine(
      'Sunrise sketching',
      'Mural work',
      'Fruit from Kabir’s store',
      'Commission painting',
      'Gallery planning',
      'Music and clean brushes'
    ),
    look: { skin: '#e6b18c', hair: '#5a2540', style: 'curly', top: '#ff96d5' },
  },
  {
    id: 'vikram',
    name: 'Vikram',
    age: 42,
    occupation: 'Business Owner',
    personality: 'Ambitious, measured, generous',
    activity: 'Reviewing plans with his team',
    mood: 'Calculating',
    income: 135000,
    savings: 920000,
    happiness: 67,
    energy: 58,
    employed: true,
    education: false,
    healthcare: true,
    visits: 2,
    goal: 'Create more local jobs.',
    memory: 'Hired a first employee from the neighbourhood.',
    relationships: [
      ['aarav', 'Mentee'],
      ['arjun', 'Architect'],
      ['kabir', 'Old friend'],
    ],
    routine: routine(
      'Reads the market report',
      'Team stand-up',
      'Client lunch',
      'Site and finance review',
      'Visits local shops',
      'Plans tomorrow'
    ),
    look: { skin: '#b87f5c', hair: '#4b4458', style: 'short', top: '#27336f', extra: 'glasses' },
  },
  {
    id: 'ishaan',
    name: 'Ishaan',
    age: 29,
    occupation: 'Teacher',
    personality: 'Patient, funny, principled',
    activity: 'Preparing a lesson outdoors',
    mood: 'Cheerful',
    income: 46000,
    savings: 115000,
    happiness: 71,
    energy: 68,
    employed: true,
    education: true,
    healthcare: false,
    visits: 4,
    goal: 'Improve education.',
    memory: 'A shy student finally asked a question.',
    relationships: [
      ['anaya', 'Student'],
      ['meera', 'Neighbour'],
      ['dev', 'Weekend football'],
    ],
    routine: routine(
      'Packs lesson cards',
      'Morning classes',
      'Staffroom lunch',
      'Tutoring circle',
      'Football with Dev',
      'Marks assignments'
    ),
    look: { skin: '#cf9470', hair: '#20141f', style: 'side', top: '#648cff' },
  },
  {
    id: 'tara',
    name: 'Tara',
    age: 27,
    occupation: 'Journalist',
    personality: 'Sharp, fearless, empathetic',
    activity: 'Interviewing shop owners',
    mood: 'Intrigued',
    income: 52000,
    savings: 98000,
    happiness: 65,
    energy: 75,
    employed: true,
    education: false,
    healthcare: true,
    visits: 7,
    goal: 'Discover the city’s hidden stories.',
    memory: 'Found an old map of the floating district.',
    relationships: [
      ['meera', 'Close friend'],
      ['riya', 'Collaborator'],
      ['arjun', 'Story source'],
    ],
    routine: routine(
      'Scans the city feed',
      'Field interviews',
      'Lunch with Meera',
      'Writes the column',
      'Walks looking for stories',
      'Files and unwinds'
    ),
    look: { skin: '#dca380', hair: '#3b1f1c', style: 'long', top: '#ff7d8a' },
  },
  {
    id: 'dev',
    name: 'Dev',
    age: 30,
    occupation: 'Chef',
    personality: 'Energetic, inventive, loyal',
    activity: 'Testing a new recipe',
    mood: 'Playful',
    income: 38000,
    savings: 84000,
    happiness: 66,
    energy: 72,
    employed: true,
    education: false,
    healthcare: false,
    visits: 5,
    goal: 'Open a restaurant.',
    memory: 'Cooked for the whole street during a power cut.',
    relationships: [
      ['kabir', 'Supplier partner'],
      ['aarav', 'Flatmate'],
      ['ishaan', 'Weekend football'],
    ],
    routine: routine(
      'Market shopping',
      'Kitchen prep',
      'Lunch service',
      'Recipe experiments',
      'Dinner service',
      'Writes restaurant notes'
    ),
    look: { skin: '#bd805a', hair: '#1a1018', style: 'short', top: '#ffffff', extra: 'cap' },
  },
];

export const residentById = (id: ResidentId) => RESIDENTS.find((r) => r.id === id)!;

export const rupees = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
