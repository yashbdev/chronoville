/** What the tour says, and what each step points at. */
import { personById, type PersonId } from '../../data/people';

export type Step = {
  title: string;
  text: (now: { touch: boolean; hiring: boolean }) => string;
  /** The first group with something on the screen is the one outlined. */
  targets: string[][];
  /** Whether the step may leave a conversation open. */
  chat?: boolean;
  examples?: boolean;
};

const tool = (n: number) => `.cs-bar-left button:nth-of-type(${n})`;
const CHAT = [['.cs-chat form'], ['[data-tour="chat"]'], ['.cs-profile', tool(2)]];

export const STEPS: ReadonlyArray<Step> = [
  {
    title: 'Explore the city',
    text: ({ touch }) =>
      touch
        ? 'Drag to turn, pinch to zoom and use two fingers to move. World brings the whole city back.'
        : 'Drag to turn, right-drag to move and scroll to zoom. World brings the whole city back.',
    targets: [['.cs-zoom', tool(1)]],
  },
  {
    title: 'Meet the residents',
    text: () =>
      'Choose someone in the city or under Agents. Their card shows who they are, and Follow keeps the camera with them.',
    targets: [['.cs-profile', tool(2)]],
  },
  {
    title: 'Chat with a resident',
    text: () =>
      'Open a resident’s card, then Chat with Agent. Ask about their day, money or friends. Voice Calling — Coming Soon.',
    targets: CHAT,
    chat: true,
  },
  {
    title: 'Commands and meetings',
    text: () =>
      'Tap an example to put it in the message box, then press Send. A meeting is agreed first, and they may say no if they are busy then.',
    targets: CHAT,
    chat: true,
    examples: true,
  },
  {
    title: 'Offer a job',
    text: ({ hiring }) =>
      hiring
        ? 'Open Build, then View job offers at Northstar Labs. You make the offer; the resident decides.'
        : 'Job offers begin once Northstar Labs has opened. Start it from Build, then return to it.',
    targets: [['.cs-hiring'], ['[data-tour="offers"]'], [tool(3)]],
  },
  {
    title: 'Build new places',
    text: () =>
      'Build adds a university, a hospital and more to empty plots. Construction takes a day of town time.',
    targets: [['.cs-panel[aria-label="Build"]'], [tool(3)]],
  },
  {
    title: 'Live Feed',
    text: () =>
      'Everything that happens, newest first. Open it and choose an entry to see who or where.',
    targets: [['.cs-feed']],
  },
  {
    title: 'Time and timelines',
    text: () =>
      'Play, pause or drag the timeline to look back. The branch button starts a second future, and Time, then Compare, sets two side by side.',
    targets: [['.cs-time', tool(5)]],
  },
  {
    title: 'Save and load',
    text: () =>
      'Save keeps the city in this browser, and it also saves itself. Load one from Settings, or with Continue Simulation on the first screen.',
    targets: [['[aria-label="Save simulation"]', '[aria-label="Settings"]']],
  },
];

/** Things to say to `to`, naming someone else. Each is understood by the written rules. */
export function examples(to: PersonId) {
  const other = personById(to === 'meera' ? 'anaya' : 'meera').name;
  return [
    'go to the café',
    'ghar jao',
    `ask ${other} how they are`,
    `Meet ${other} tomorrow at 8 pm`,
  ];
}
