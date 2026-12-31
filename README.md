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
| Answering a request you sent a resident with      | Language model, within a fixed set of answers  | Written rules                       |
| Answers to job offers                             | Language model                                 | Written rules                       |
| Rewording the newspaper or an explanation         | Language model, on request                     | Not offered                         |
| Money, prices, taxes, time, movement, friendships | **Always written rules**                       | **Always written rules**            |

Everything a resident says or decides is marked **AI** or **Rule**. The status in the top bar says which of
the two is at work. On `localhost` the rules also step in whenever Ollama is missing, slow or wrong.

## Asking residents to do things

Write to a resident in their chat, in English, Hindi or Hinglish: “go to the café”, “ghar jao”, “ask Meera if
they will join my project”, “Kabir ko lunch ke liye bulao”, “Anaya ko propose karo”, “shaam ko garden jao”,
“cancel”. The request is read by written rules, and by the language model where those cannot make it out; when
it could mean two things, the resident asks. Both sides choose for themselves, feelings take time to grow, and
a no is respected. What a resident says about the past comes only from what the city recorded. It is carried
out in the city: they walk there, the two speak, and the answer is reported back. A new kind of request
is one entry in [actions.ts](src/dashboard/sim/actions.ts). Asking changes no job, salary or money; an accepted
coffee or lunch is paid for at Corner Coffee like any other visit.

Several steps can be given at once (“pehle coffee shop jao, phir Meera se milo, phir ghar jao”), a time can
be set (“kal subah 10 baje”, “do ghante baad”), and a resident can telephone or message someone instead of
walking over. A meeting agreed on the telephone stays scheduled until the two have actually met.

## What residents remember about you

Tell one your name, likes or work and they keep it, in this town’s save on this device only. The memory
button in the chat shows it, and lets you correct or erase it. Nothing of it is sent to the hosted model.
The local model writes poor Hindi, so with it, Hindi and Hinglish chat is answered by written lines.

## Their own lives

Each morning residents make plans from their routine, energy, savings and friendships: a pastime, a
coffee with a friend, a date. They keep them, put them back once with a reason, or call them off.
Friendships and romance can begin between them (adults only, never between a teacher or mentor and
their student, and a no is respected). A request that was put off or left to be discussed is picked
up again once. Feelings show in posture, gestures and face, and fade. Ask anyone "what are your
plans?" or "aaj kya plan hai?" and the answer comes from the record.

All of this follows from the city's seed and costs no model request. A city saved earlier keeps its
past as it was and begins its own life from where it had got to.

## Features

- A 3D city by day and night, with weather, a metro, doors that open, and residents who walk, work, sit and talk
- Ten residents and up to four newcomers, each with a routine, a character, 32 private memories and changing ties
- Job offers, promotions, a payroll exact to the rupee, a grocery, a bank with installments, rent and property,
  and income tax into a city treasury
- World Controls for salaries, prices, tax and passing scenarios; buildings of your own; a daily newspaper
- Up to 26 timelines: rewind, snapshots, named branches, an interactive tree, comparison down to the payslip,
  explanations with their sources, and JSON export
- Saves in this browser. No account, no cookies, no server of its own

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

**Conversation.** Greetings, feelings, jokes, questions about a resident and the like are answered by written lines in
English, Hindi or Hinglish. The local model is used for open talk in English: its Hindi is poor. Each reply is tagged
**AI** (the model wrote it), **AI-assisted** (the model chose or understood, the words are written) or **Rule**.

**A backup model (optional).** `ollama pull gemma3:4b` (about 3.4 GB). If the first model fails, sends something
unreadable or takes too long, the same question is asked of this one, and the status line says so. Only one of the two
is kept loaded, so a switch costs a few extra seconds. It follows requests less well and invents more than the first
model, so it is a stand-in, not an equal. It is never a cloud model: if both fail, the written rules answer.

### Voice calling (coming soon)

Calls between you and a resident are switched off for now: the call buttons read **Coming Soon**, the microphone,
speech recognition and spoken replies are not used, and a resident who would have rung you sends a message instead.
Residents still ring each other. Set `voiceCalling` to `true` in
[src/dashboard/features.ts](src/dashboard/features.ts) to turn it back on; the rest of this section applies then.

On a call, **Unmute mic** and speak. A short pause sends what you said, the reply is read aloud, and it listens again.

Speech is turned into text by [whisper.cpp](https://github.com/ggml-org/whisper.cpp) on your own computer, under
`npm run dev` or `npm run preview`. Install it with `brew install whisper-cpp` and put a multilingual model at
`~/.local/share/whisper.cpp/models/ggml-base.bin` (about 150 MB) or `ggml-small.bin` (about 470 MB, much better at
Hindi). The small one is used when both are there. Without them, Chrome's on-device recogniser is used where it has a
speech pack; otherwise you type. The sound is never written to disk or sent anywhere.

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
- The city itself is silent, and voice calling is not switched on yet. When it is, replies are read with the voices
  installed on the computer.
- Voice typing will need whisper.cpp or Chrome's speech pack. With the small base model, Hindi and Hinglish are often
  misheard.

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

No cookies and no accounts. The published site counts visits and page speed with
[Cloudflare Web Analytics](DEPLOYMENT.md#visit-statistics); what you type, what residents remember and your saved
cities are never part of that. A development server or a preview on your computer is not counted. Cities and settings are kept in this browser (IndexedDB and local storage). With
Ollama, messages stay on your computer. The microphone is not used while voice calling is off. A published site sends nothing anywhere, unless its owner has set up
the optional [hosted model](worker/README.md) (Built with Llama). Then chats, requests you send residents with, job offers and requests for plainer
wording go to Cloudflare, with the parts of the simulated city they need, and the page says so.

## More

- [ARCHITECTURE.md](ARCHITECTURE.md): how it works
- [DEPLOYMENT.md](DEPLOYMENT.md): publishing, rolling back, and what to settle first
- [CREDITS.md](CREDITS.md): other people's work in it, and its licences
- [CHANGELOG.md](CHANGELOG.md): what changed

Designed and developed by Yash. No licence for reuse of the code has been chosen yet. Some artwork was made with AI, and rights in it are not all verified: see [CREDITS.md](CREDITS.md).
