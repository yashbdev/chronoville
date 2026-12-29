# CHRONOVILLE

**One World. Infinite Futures.**

A life simulation of a fictional floating city, in the browser. Ten residents have homes, jobs, money,
friendships and memories. You can follow and talk to them, change wages, prices and taxes, rewind time, split it
into branches, and see in figures why two futures differ.

Everyone and everything in it is invented. Its outcomes follow written rules and predict nothing about real
people, cities or economies.

## What is AI here, and what is not

|                                                   | On your own computer, with Ollama              | Published site                      |
| ------------------------------------------------- | ---------------------------------------------- | ----------------------------------- |
| A resident's choice once a day                    | Language model picks from what the rules allow | Written rules pick                  |
| Conversations between residents                   | Language model writes the words                | Prepared lines                      |
| Your chat with a resident                         | Language model answers in character            | Answers from the resident's records |
| Answers to job offers                             | Language model                                 | Written rules                       |
| Rewording the newspaper or an explanation         | Language model, on request                     | Not offered                         |
| Money, prices, taxes, time, movement, friendships | **Always written rules**                       | **Always written rules**            |

Everything a resident says or decides is marked **AI** or **Rule**. The status in the top bar says which of
the two is at work. On `localhost` the rules also step in whenever Ollama is missing, slow or wrong.

## Features

- A 3D city by day and night, with weather, a metro, doors that open, and residents who walk, work, sit and talk
- Ten residents and up to four newcomers, each with a routine, a character, 32 private memories and changing ties
- Job offers, promotions, a payroll exact to the rupee, a grocery, a bank with installments, rent and property,
  and income tax into a city treasury
- World Controls for salaries, prices, tax and passing scenarios; buildings of your own; a daily newspaper
- Up to 26 timelines: rewind, snapshots, named branches, an interactive tree, comparison down to the payslip,
  explanations with their sources, and JSON export
- Saves in this browser. No account, no tracking, no server

## Run it

Needs [Node.js](https://nodejs.org) 22.18 or newer.

```bash
npm install
npm run dev        # http://localhost:5173, the simulation is at /#/simulation
```

### With the local model (optional)

1. Install [Ollama](https://ollama.com) and start it.
2. `ollama pull qwen3:4b-instruct-2507-q4_K_M` (about 2.5 GB)
3. Open the simulation. The top bar changes from **AI offline** to **Local AI** within 15 seconds.

No key and no account are needed, and nothing leaves the computer. It was developed on an Apple M1 with 16 GB, where
a decision takes about 4 seconds.

### Commands

| Command                          | What it does                                                     |
| -------------------------------- | ---------------------------------------------------------------- |
| `npm run dev`                    | Development server, with the door to Ollama                      |
| `npm run build`                  | Type check and production build in `dist/`                       |
| `npm run preview`                | Serves `dist/` on http://localhost:4173, with the door to Ollama |
| `npm test`                       | Simulation, saves, AI modes, proxy and Worker, without a browser |
| `npm run check`                  | Everything a release needs: lint, format, tests, build, contents |
| `VITE_AI_MODE=rules npm run dev` | The site as visitors will see it, without a model                |

Settings for a build are explained in [.env.example](.env.example).

## Built with

React 19, TypeScript, Vite, three.js with React Three Fiber, Tailwind CSS 4, GSAP and Lucide icons. Ollama is optional.

## Measured

On an Apple M1 with 16 GB, in Chrome, at 1440 × 900 on a 2x screen, on 28 December 2026.

| Measure                                        | Result         |
| ---------------------------------------------- | -------------- |
| Auto graphics, model idle / writing            | 60 / 42–43 fps |
| High graphics, model idle / writing            | 47–49 / 32 fps |
| Choices usable, city in view, on a first visit | 0.17 s, 1.34 s |
| Homepage download on opening                   | 0.98 MB        |
| A saved city with five timelines of 30 days    | 0.71 MB        |

These come from the build of Phase 11, in a visible window. On 29 December the 1.0 build was run beside it, both hidden, and
showed no difference beyond run-to-run variation.

## Browsers

Needs WebGL 2 for the 3D city. Without it the city is shown as a painting and the simulation still runs.

| Browser                                 | State                                                   |
| --------------------------------------- | ------------------------------------------------------- |
| Chrome, desktop                         | Tested, and developed in it                             |
| Safari's engine (WebKit) on the desktop | Tested at desktop and phone size; Safari itself was not |
| Phone and tablet sizes                  | Tested in emulation only, never on a real device        |
| Edge, Firefox, Android, iPhone          | Not tested yet                                          |

## Known limits

- At 5x and 10x speed, residents' feet slide: they cover more ground than legs can.
- High graphics do not reach 60 fps on an M1 at full resolution.
- A small language model can repeat itself or embellish. It can never change money, time or the city.
- 26 timelines a city, which cannot be merged or deleted. An export cannot be read back in.
- A save belongs to one browser at one address. Clearing the browser's data removes it.
- There is no sound.

## If something goes wrong

| What you see                              | What helps                                                                  |
| ----------------------------------------- | --------------------------------------------------------------------------- |
| **AI offline** on your own computer       | Start Ollama; it is noticed within 15 seconds                               |
| **Model missing**                         | `ollama pull qwen3:4b-instruct-2507-q4_K_M`                                 |
| **Rule-based** in the top bar             | Normal on a published site: there is no model there                         |
| The painted city instead of 3D            | Turn on hardware acceleration, then **Try 3D again**                        |
| “The 3D city is taking longer than usual” | **Load again**, or **Go on without 3D**                                     |
| It is slow                                | Settings, Graphics, **Balanced** or **Low**                                 |
| A save is damaged                         | It is rebuilt from its recorded decisions; the damaged copy is kept         |
| “Could not save”                          | Leave private browsing or free some space; **Time**, **Export** still works |
| The simulation does not open              | Reload. `chronovilleReport()` in the browser's console says how far it got  |

## Privacy

No analytics, no cookies, no accounts. Cities and settings are kept in this browser (IndexedDB and local storage). With
Ollama, messages stay on your computer. A published site sends nothing anywhere, unless its owner has set up
the optional [hosted model](worker/README.md) (Built with Llama). Then chats, job offers and requests for plainer
wording go to Cloudflare, with the parts of the simulated city they need, and the page says so.

## More

- [ARCHITECTURE.md](ARCHITECTURE.md): how it works
- [DEPLOYMENT.md](DEPLOYMENT.md): publishing, rolling back, and what to settle first
- [CREDITS.md](CREDITS.md): other people's work in it, and its licences
- [CHANGELOG.md](CHANGELOG.md): what changed

Designed and developed by Yash. No licence for reuse of the code has been chosen yet. Some artwork was made with AI, and rights in it are not all verified: see [CREDITS.md](CREDITS.md).
