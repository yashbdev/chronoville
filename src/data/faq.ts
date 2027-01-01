import { MODE } from '../dashboard/ai/mode';

/** What this very page can do: a published one has no language model on the visitor's computer. */
const HOW = {
  local:
    'A language model running on your own computer, through Ollama, suggests what residents do and say, and the city’s rules decide what is possible. Without it, everything still works by the rules alone.',
  public:
    'Their daily choices follow the city’s written rules. If you say you are 18 or older, a hosted language model answers for them when you write to a resident, and the rules decide what is possible. Otherwise, and when its free answers are used up, everything works by the rules alone.',
  rules:
    'In this public version they follow the city’s written rules, which weigh their needs, money, friendships and memories. When the project runs on your own computer, a language model can suggest what residents do and say instead, and the rules decide what is possible.',
}[MODE];
const DATA =
  MODE === 'public'
    ? 'No. There is no sign-in, and your city is saved only in this browser. A language model hosted on Cloudflare is used only if you say you are 18 or older, and text is sent to it only when you ask for something. A chat sends your message, the last few lines of that conversation and that resident’s record. Sending a resident to ask or tell someone something sends those words and the other resident’s record. If it is unclear what a message asks for, the message is sent once with the names of residents and places, to work that out. A job offer, or plainer wording for the newspaper or an explanation, sends the facts from your simulated city that it needs, with any names you gave things. Cloudflare also sees your internet address, which is used to keep the daily limits.'
    : MODE === 'local'
      ? 'No. There is no sign-in and nothing is sent to a server.'
      : 'No. There is no sign-in, and your city is saved only in this browser.';

/** Said wherever the site is published: see server/analytics.ts. */
const COUNTED =
  ' The published site counts visits and page speed with Cloudflare Web Analytics, which sets no cookies. What you type, what residents remember and your saved cities are not part of it.';
const PRIVACY = MODE === 'local' ? DATA : DATA + COUNTED;

export const FAQ: ReadonlyArray<readonly [string, string]> = [
  [
    'What is Chronoville?',
    'A free AI life simulator: a virtual 3D city that floats in the sky and runs in your browser. This page introduces ten of its residents with sample data; Enter World opens the living city, where they work, talk, remember and make plans.',
  ],
  [
    'How do AI residents make decisions?',
    `${HOW} The examples on this page are written in advance.`,
  ],
  [
    'Can I control individual citizens?',
    'No. You can follow and talk to each resident and change the conditions of their world, but you cannot direct a person.',
  ],
  [
    'How does time travel work?',
    'In the simulation, drag the timeline to any moment that has happened, look around, and create a branch to carry on from there. The slider on this page shows thirty sample days.',
  ],
  [
    'Can I create multiple timelines?',
    'Yes. Every branch is a timeline of its own, the original stays as it was, and any two can be compared side by side.',
  ],
  [
    'Are the simulated outcomes real predictions?',
    'No. All people, figures and events are fictional and say nothing about real cities or lives.',
  ],
  [
    'Can I save my simulation?',
    'Yes. The city is saved in this browser, by itself and whenever you press Save. Clearing browser data removes it. Changes made on this page are not saved.',
  ],
  ['Is Chronoville free to explore?', 'Yes, this demo is free and uses no paid services.'],
  ['Does Chronoville require an account?', PRIVACY],
];
