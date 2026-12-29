# Architecture

For developers. The one idea behind it: **the simulation decides, everything else only watches or suggests.**
The 3D city, the interface and the language model can each fail without changing what is true in the city.

```text
 visitor ──► interface (React) ──► Simulation ──► timeline: seed + commands
                  ▲                    │                    │
                  │                    ▼                    ▼
              3D city ◄──────── state at a minute ◄── events, snapshots ──► IndexedDB
                                       ▲
   language model ──► checked answer ──┘   (or a written rule)
```

## Where things are

| Folder                             | Holds                                                                                            |
| ---------------------------------- | ------------------------------------------------------------------------------------------------ |
| `src/components/`, `src/sim/`      | The homepage. Its small previews use fixed sample data                                           |
| `src/animations/`, `src/render3d/` | Homepage motion, birds, and the 3D pictures of its sections                                      |
| `src/dashboard/sim/`               | The simulation: no React, no 3D, no network                                                      |
| `src/dashboard/ai/`                | Questions to the model, checks of its answers, and the rules without one                         |
| `src/dashboard/city/`              | The 3D city, the residents' bodies and faces, camera and quality                                 |
| `src/dashboard/ui/`                | Panels, dialogs, timeline tree and comparison                                                    |
| `src/city3d/`                      | Building parts and materials for the city, and an early prototype that only the dev server shows |
| `server/`                          | The local door to Ollama, and what a published page needs                                        |
| `worker/`                          | An optional hosted answerer, not deployed                                                        |
| `tests/`, `scripts/`               | Checks that need no browser                                                                      |

`Root.tsx` chooses the page from the address: `#/simulation` is the simulation, anything else the homepage. Hash
addresses work on any static host. The simulation's code and models are fetched when someone reaches for
**Enter World**, not before.

## The simulation

A **timeline** is a seed and a list of **commands** (build, decide, talk, a deal such as a raise). Living it gives
**events** (the log) and a **state** for each minute. The same seed and commands always give the same story:

- Chance comes from `noise(seed, day, person, …)` in `calendar.ts`, never from `Math.random`.
- One simulated minute passes in a second at 1x. Playing, jumping and replaying go through the same step.
- A **snapshot** of the state is kept every 6 hours. Going to a moment loads the one before it and lives on from there.
- The log is written once. Going back only reads it, so nothing is ever paid twice.

`RULES` in `simulation.ts` numbers the rules. A save made under older ones is lived again from its commands
(`relive`), and days that were already lived keep their old rounding.

### Money

Every movement goes through `transfer` in `money.ts`: from one account to another, in whole rupees, or not at all. It
gets an ID such as `A-00038`, the timeline and the number there. Salaries that do not divide evenly carry the
remainder to the next payday. Tax and scenarios are worked out as money moves and never written back into a salary, so
they cannot add up.

| File          | Holds                                                                       |
| ------------- | --------------------------------------------------------------------------- |
| `jobs.ts`     | Offers and promotions                                                       |
| `shop.ts`     | Green Basket: stock, receipts, restocking from the shop's own cash          |
| `pricing.ts`  | A price that follows days of stock, at most ₹5 a day                        |
| `bank.ts`     | Loans at 5% flat in five installments, with missed payments asked for again |
| `homes.ts`    | Twelve flats, rent every 30 days, buying                                    |
| `policies.ts` | Salaries, prices, income tax, inflation and shortages                       |
| `growth.ts`   | Buildings of your own and new residents                                     |

### People

`social.ts` keeps friendship, trust, familiarity and conflict (0 to 100) for each pair. They change only by fixed
amounts that depend on a conversation's tone and topic, and the rules choose the tone. `memory.ts` keeps up to 32
memories a person; `context.ts` picks what bears on a choice.

### Time travel

A **branch** starts from any minute or snapshot of a timeline and takes the history up to there. No other timeline is
touched afterwards. Changing something in the past always makes a branch first. `compare.ts` puts two timelines side by
side at one moment and links each difference to payslips and events by references such as `B#805`. `explain.ts` marks
every sentence as a calculation, a recorded cause, something both inherited, or an observation.

## Decisions and the language model

1. A resident's turn comes once a day. The rules choose the kind of choice and list the actions allowed now.
2. The model gets that person's own record and the list, and must answer in a fixed JSON form.
3. `validate.ts` refuses anything that is not on the list or not in the form. Text is cleaned and cut.
4. The engine checks again that the action is still possible, applies its effects, and records it as a command.
5. If the model is missing, slow, wrong or overtaken by the clock, a rule decides, and is recorded as **Rule**.

Because the answer itself is recorded, replaying never asks the model again. Chats are kept but never change the city.
Newspaper and explanation texts are used only if every name, amount and date is still the same.

| Mode (`ai/mode.ts`) | When                                         | Asks                                               |
| ------------------- | -------------------------------------------- | -------------------------------------------------- |
| `local`             | The page is opened from `localhost`          | Ollama, through `server/ollamaProxy.ts`            |
| `public`            | Published, and built with `VITE_AI_ENDPOINT` | The project's Worker, only for what a visitor asks |
| `rules`             | Published without one, the default           | Nobody. No request is made at all                  |

`local` can never be chosen on a published address, so a visitor's own computer is never searched for Ollama. The local
door accepts only this computer's own page, fixes the model and its limits, and answers one question at a time.

## The 3D city

- `city/map.ts` turns the simulation's places into the drawn ones. Where someone stands follows from the minute alone
  (`walk.ts`), so pause, rewind and speed cannot disagree with the picture.
- The city is built in steps of a few milliseconds (`steps.ts`), so the first choices can be used meanwhile.
- `governor.ts` lowers the resolution in small steps when frames are late. **High** gives up less than **Auto**.
- Leaving the city frees its graphics memory (`render3d/release.ts`). Models and textures already loaded are kept, so that a
  second visit is quick.
- Residents' files are fetched at 512 px, with larger pictures for close views.

## When something fails

| What                          | Then                                                                        |
| ----------------------------- | --------------------------------------------------------------------------- |
| The page's files do not load  | `index.html` says so after 20 s at the latest, with **Try again**           |
| Simulation code does not load | An error page with **Try again** and a way home                             |
| 3D is unavailable or lost     | The painted city; the simulation goes on; **Try 3D again** if it had worked |
| The city takes over 15 s      | **Load again** or **Go on without 3D**                                      |
| A start fails                 | The choices stay, say so, and can be used again                             |
| A save is damaged             | `restore` in `storage.ts` lives it again from its commands, under a new id  |
| Storage is full or blocked    | A message with the reason; the earlier save is untouched                    |

`utils/report.ts` keeps the last 80 steps of starting up in memory. `chronovilleReport()` in the console prints them. It
holds nothing a visitor typed and is sent nowhere.

## Two rules for changes

- Never change a memory, decision or event in place. Snapshots share them; make a new one.
- Any script that starts Vite needs a cache folder of its own, as in `tests/load.mjs`. Sharing the dev server's once made
  the page go black.
