import { MODE } from '../dashboard/ai/mode';

/** Each of these runs in the simulation. The page shows a small sample of it, with fixed data. */
export const FEATURES: ReadonlyArray<{
  id: string;
  title: string;
  text: string;
}> = [
  {
    id: 'residents',
    title: 'Autonomous Residents',
    text: `Residents decide for themselves what to do next: ${
      MODE === 'local'
        ? 'with a language model on your own computer when it is running, and by clear rules when it is not'
        : 'by clear rules that weigh their needs, money, friendships and memories'
    }. Here is a sample day for each of them.`,
  },
  {
    id: 'relationships',
    title: 'Dynamic Relationships',
    text: 'Friendships and partnerships grow and fade with what people go through together. This map shows a sample of who knows whom.',
  },
  {
    id: 'economy',
    title: 'Living Economy',
    text: 'Jobs, promotions, businesses, loans, rent and prices all follow from one another. Switch decisions to see sample incomes move.',
  },
  {
    id: 'controls',
    title: 'World Controls',
    text: 'Set taxes and wages, build, welcome newcomers and read about it in the city’s paper. This small preview changes what gets built and the time of day.',
  },
  {
    id: 'memory',
    title: 'Memory and Personality',
    text: 'What people live through stays with them and shapes what they choose later. Here is a sample personality and memory for each.',
  },
  {
    id: 'time',
    title: 'Time Travel',
    text: 'Go back to any moment of a simulation and carry on from there. Here, scrub through thirty sample days.',
  },
  {
    id: 'parallel',
    title: 'Parallel Timelines',
    text: 'Branch as often as you like and compare any two futures side by side. Here are two versions of one month.',
  },
  {
    id: 'events',
    title: 'Live Event Feed',
    text: 'Everything that happens is written down as it happens. These are the sample events that follow a decision; filter them by resident.',
  },
  {
    id: 'stats',
    title: 'Statistics and Analytics',
    text: 'City-wide figures calculated from its residents, here from the ten sample ones.',
  },
  {
    id: 'chat',
    title: 'AI Conversations',
    text: `In the simulation you can talk with any resident${
      {
        local: ', answered by a language model on your own computer',
        public: ', answered by a hosted language model while its free answers last',
        rules:
          '. In this public version the answers come from their own records by written rules; run the project on your computer to have a language model answer',
      }[MODE]
    }. The replies below are examples written in advance.`,
  },
];
