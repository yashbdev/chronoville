import type { ResidentId } from './residents';

export type DecisionId = 'company' | 'university' | 'hospital';
export const DECISION_IDS: ReadonlyArray<DecisionId> = ['company', 'university', 'hospital'];

export type Effect = {
  income?: number;
  savings?: number;
  happiness: number;
  energy?: number;
  employed?: boolean;
  education?: boolean;
  healthcare?: boolean;
  visits?: number;
  /** Day on which the headline change happens. */
  day: 10 | 20 | 30;
  activity: string;
  mood: string;
  outcome: string;
  reaction?: string;
};

export type Decision = {
  id: DecisionId;
  number: string;
  title: string;
  building: string;
  summary: string;
  highlights: string[];
  why: string;
  transport: string;
  jobs: string;
  affected: ResidentId[];
  effects: Record<ResidentId, Effect>;
};

export const DECISIONS: Record<DecisionId, Decision> = {
  company: {
    id: 'company',
    number: '01',
    title: 'Open a Company',
    building: 'Northstar Labs',
    summary: 'A technology studio opens on the empty plot.',
    highlights: [
      'New employment opportunities appear',
      'Aarav applies for a job',
      'Kabir receives additional customers',
      'Vikram considers expanding his business',
    ],
    why: 'A new employer raises incomes and daytime foot traffic, so nearby shops and suppliers gain first. Study and healthcare access barely move because nothing about them changed.',
    transport: 'Busy commuter traffic',
    jobs: 'Engineering, design and office roles',
    affected: ['aarav', 'kabir', 'vikram', 'riya'],
    effects: {
      aarav: {
        income: 36000,
        savings: 22000,
        happiness: 14,
        energy: -8,
        employed: true,
        visits: 1,
        day: 10,
        activity: 'Shipping code at Northstar Labs',
        mood: 'Thrilled',
        outcome: 'Accepted a software engineering position.',
        reaction: 'I applied this morning!',
      },
      meera: {
        happiness: 1,
        day: 30,
        activity: 'Treating stressed office workers',
        mood: 'Busy',
        outcome: 'Added evening consultation hours.',
      },
      kabir: {
        income: 9000,
        savings: 8000,
        happiness: 9,
        energy: -4,
        visits: 1,
        day: 10,
        activity: 'Serving a lunchtime queue',
        mood: 'Delighted',
        outcome: 'Hired help for the lunchtime rush.',
        reaction: 'More customers already.',
      },
      anaya: {
        happiness: 3,
        education: true,
        day: 20,
        activity: 'Attending a weekend coding workshop',
        mood: 'Motivated',
        outcome: 'Joined the company’s weekend coding workshop.',
      },
      arjun: {
        income: 6000,
        happiness: 4,
        day: 20,
        activity: 'Designing the office courtyard',
        mood: 'Inspired',
        outcome: 'Designed a green courtyard for the company.',
      },
      riya: {
        income: 14000,
        savings: 6000,
        happiness: 8,
        employed: true,
        visits: 1,
        day: 20,
        activity: 'Designing brand art for Northstar',
        mood: 'Confident',
        outcome: 'Took a part-time design role.',
        reaction: 'They need a designer!',
      },
      vikram: {
        income: 12000,
        savings: 40000,
        happiness: 5,
        energy: -5,
        visits: 1,
        day: 30,
        activity: 'Planning a second workspace',
        mood: 'Ambitious',
        outcome: 'Began planning a business expansion.',
        reaction: 'Time to expand?',
      },
      ishaan: {
        happiness: 1,
        education: true,
        day: 30,
        activity: 'Running an evening digital class',
        mood: 'Cheerful',
        outcome: 'Started an evening digital-skills class.',
      },
      tara: {
        income: 3000,
        happiness: 3,
        day: 10,
        activity: 'Reporting on the new employer',
        mood: 'Energised',
        outcome: 'Wrote the launch story for Northstar Labs.',
      },
      dev: {
        income: 7000,
        savings: 9000,
        happiness: 6,
        energy: -6,
        day: 20,
        activity: 'Catering office lunches',
        mood: 'Buzzing',
        outcome: 'Began catering the company’s lunches.',
      },
    },
  },
  university: {
    id: 'university',
    number: '02',
    title: 'Build a University',
    building: 'Skylight University',
    summary: 'A campus with a domed library rises on the empty plot.',
    highlights: [
      'Anaya enrolls in a new course',
      'Ishaan receives a teaching opportunity',
      'Local businesses receive student customers',
    ],
    why: 'A campus widens access to learning first and pays off in income later. Students add steady business to shops, while jobs grow more slowly than with a new company.',
    transport: 'Cycles and student shuttles',
    jobs: 'Teaching, research and campus roles',
    affected: ['anaya', 'ishaan', 'kabir', 'aarav', 'dev'],
    effects: {
      aarav: {
        happiness: 9,
        education: true,
        visits: 1,
        day: 10,
        activity: 'Studying advanced systems',
        mood: 'Absorbed',
        outcome: 'Enrolled in an advanced technology course.',
        reaction: 'An advanced course? Yes.',
      },
      meera: {
        income: 4000,
        happiness: 3,
        day: 30,
        activity: 'Guest-lecturing on public health',
        mood: 'Proud',
        outcome: 'Became a guest lecturer in public health.',
      },
      kabir: {
        income: 7000,
        savings: 6000,
        happiness: 7,
        visits: 2,
        day: 20,
        activity: 'Selling snacks to students',
        mood: 'Pleased',
        outcome: 'Added a student corner to the store.',
        reaction: 'Students love my samosas.',
      },
      anaya: {
        income: 9000,
        savings: 7000,
        happiness: 16,
        energy: -6,
        employed: true,
        education: true,
        visits: 2,
        day: 10,
        activity: 'In the new physics lab',
        mood: 'Elated',
        outcome: 'Enrolled in a research course and lab assistantship.',
        reaction: 'I am enrolled!',
      },
      arjun: {
        income: 8000,
        happiness: 6,
        education: true,
        day: 20,
        activity: 'Studying green materials',
        mood: 'Inspired',
        outcome: 'Joined a sustainable-materials programme.',
      },
      riya: {
        income: 8000,
        happiness: 9,
        education: true,
        day: 20,
        activity: 'Teaching an art studio',
        mood: 'Fulfilled',
        outcome: 'Started teaching a campus art studio.',
      },
      vikram: {
        income: 5000,
        happiness: 3,
        day: 30,
        activity: 'Funding student projects',
        mood: 'Interested',
        outcome: 'Began funding student projects.',
      },
      ishaan: {
        income: 18000,
        savings: 15000,
        happiness: 13,
        energy: -5,
        education: true,
        day: 10,
        activity: 'Lecturing at Skylight University',
        mood: 'Overjoyed',
        outcome: 'Accepted a university teaching position.',
        reaction: 'They offered me a post!',
      },
      tara: {
        happiness: 4,
        education: true,
        day: 30,
        activity: 'Taking a documentary workshop',
        mood: 'Creative',
        outcome: 'Joined a documentary workshop.',
      },
      dev: {
        income: 6000,
        savings: 5000,
        happiness: 6,
        energy: -4,
        visits: 1,
        day: 20,
        activity: 'Running a campus food stall',
        mood: 'Upbeat',
        outcome: 'Opened a campus food stall.',
      },
    },
  },
  hospital: {
    id: 'hospital',
    number: '03',
    title: 'Open a Hospital',
    building: 'Lotus Hospital',
    summary: 'A bright care centre opens with a healing garden.',
    highlights: [
      'Meera receives a new opportunity',
      'Healthcare availability improves',
      'New healthcare jobs appear',
    ],
    why: 'Care moves closer to everyone, so health access and wellbeing improve most. It creates specialised jobs, but changes shop traffic and study options less.',
    transport: 'Ambulances and calmer streets',
    jobs: 'Clinical, support and care roles',
    affected: ['meera', 'anaya', 'riya', 'dev'],
    effects: {
      aarav: {
        income: 14000,
        savings: 6000,
        happiness: 7,
        employed: true,
        healthcare: true,
        day: 20,
        activity: 'Building hospital booking software',
        mood: 'Purposeful',
        outcome: 'Took a contract building hospital systems.',
      },
      meera: {
        income: 24000,
        savings: 30000,
        happiness: 17,
        energy: -9,
        visits: 1,
        day: 10,
        activity: 'Leading the new family clinic',
        mood: 'Radiant',
        outcome: 'Was invited to lead the family clinic.',
        reaction: 'My own clinic wing!',
      },
      kabir: {
        income: 4000,
        happiness: 4,
        day: 20,
        activity: 'Delivering to the hospital café',
        mood: 'Content',
        outcome: 'Started supplying the hospital café.',
      },
      anaya: {
        income: 6000,
        happiness: 7,
        employed: true,
        healthcare: true,
        day: 20,
        activity: 'Assisting in the hospital lab',
        mood: 'Engaged',
        outcome: 'Joined the hospital lab as a part-time assistant.',
        reaction: 'A real lab, part-time!',
      },
      arjun: {
        income: 7000,
        happiness: 4,
        day: 10,
        activity: 'Designing the healing garden',
        mood: 'Calm',
        outcome: 'Designed the hospital’s healing garden.',
      },
      riya: {
        income: 5000,
        happiness: 9,
        healthcare: true,
        day: 30,
        activity: 'Painting the children’s ward',
        mood: 'Warm',
        outcome: 'Was commissioned to paint the children’s ward.',
        reaction: 'Murals for the children.',
      },
      vikram: {
        happiness: 4,
        day: 30,
        activity: 'Arranging staff health cover',
        mood: 'Reassured',
        outcome: 'Added health cover for employees.',
      },
      ishaan: {
        happiness: 6,
        healthcare: true,
        day: 10,
        activity: 'Running a school health day',
        mood: 'Relieved',
        outcome: 'Organised a school health programme.',
      },
      tara: {
        happiness: 4,
        day: 10,
        activity: 'Following the first patients’ stories',
        mood: 'Moved',
        outcome: 'Published a series on neighbourhood care.',
      },
      dev: {
        income: 8000,
        savings: 6000,
        happiness: 9,
        healthcare: true,
        day: 20,
        activity: 'Planning hospital meal menus',
        mood: 'Proud',
        outcome: 'Became the hospital’s menu consultant.',
        reaction: 'Healthy menus, coming up.',
      },
    },
  },
};
