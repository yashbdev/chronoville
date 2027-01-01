# CHRONOVILLE

**One World. Infinite Futures.** A free life and city simulation that runs in your browser. Follow ten residents of
a floating 3D city, talk to them, change how their economy works, then rewind and try another future.

<p align="center">
  <a href="https://yashbdev.github.io/chronoville/"><img src="https://img.shields.io/badge/%E2%96%B6%20Play%20Live-CHRONOVILLE-6d4aff?style=for-the-badge" alt="Play CHRONOVILLE live" height="44"></a>
</p>

<p align="center">No sign-up · No download · No payment</p>

Everyone and everything in the city is invented. Its outcomes follow written rules and predict nothing about real
people, cities or economies.

## Rewind time. Compare futures. Get to know the residents.

| ⏪ Alternate timelines                                    | 💬 Residents with their own lives                         |
| --------------------------------------------------------- | --------------------------------------------------------- |
| Go back, change one thing and watch the city run again    | Ask them things in English, Hindi or Hinglish             |
| Keep both futures as named branches                       | They walk there, meet and telephone, or say no            |
| See in figures and sources why the two came out different | They make plans, friends and memories without being asked |

## Start here

Choose **Explore Demo**, take the optional 2-minute tour, open a resident's chat and try:

- `go to the café`
- `ghar jao`
- `ask Meera how they are`

## Rewind and alternate timelines

**Ask “what if?” and see the answer.** Go back to an earlier moment, change something, and let the city run
again. Keep snapshots and named branches, see them in an interactive tree, and compare two futures down to a resident's payslip. An explanation of why they differ
lists its sources. A city can hold up to 26 timelines, and its history can be exported as JSON.

## Residents and relationships

Each morning residents make plans from their routine, energy, savings and friendships: a pastime, a coffee with a
friend, a date. They keep them, put them back once with a reason, or call them off. Friendships and romance can grow
between them (adults only, never between a teacher or mentor and their student, and a no is respected).

You can ask one to go somewhere, meet someone, pass on a message or ask a question, now or later:

- “Kabir ko lunch ke liye bulao”
- “pehle coffee shop jao, phir Meera se milo, phir ghar jao”
- “what are your plans?”

They decide for themselves, so they may refuse or ask what you mean. If you tell a resident your name, work or
likes, they remember it; the memory button shows it and lets you correct or erase it.

## Key features

- A 3D city by day and night, with weather, a metro, opening doors, and residents who walk, work, sit and talk
- Ten residents and up to four newcomers, each with a home, job, money, routine, character and memories
- Chat and requests in English, Hindi or Hinglish, with phone messages and scheduled meetings
- Jobs, prices, taxes, banking and property that you can follow to the rupee
- Rewind, branch the city into alternate timelines and compare them
- A daily newspaper, and explanations that show where their figures come from
- Your cities are saved in your browser

## Economy and city building

- Job offers, promotions and a payroll exact to the rupee
- A grocery, a bank with instalments, rent and property, and income tax into a city treasury
- **World Controls** for salaries, prices, tax and passing scenarios
- New buildings of your choice on empty plots, including homes that bring newcomers

## AI: what it does and what it does not

Money, prices, taxes, time, movement and friendships **always follow written rules**. No model can change them.

|                                                       | Play Live (hosted model)       | On your computer with Ollama                |
| ----------------------------------------------------- | ------------------------------ | ------------------------------------------- |
| Your open chat with a resident                        | Llama answers                  | Local model answers, in English             |
| Questions about what the city has recorded            | Answered from the records      | Answered from the records                   |
| Requests to a resident, and job offers                | Llama, within what rules allow | Local model, within what rules allow        |
| Rewording the newspaper or an explanation, if you ask | Llama                          | Local model                                 |
| A resident's choice once a day                        | Written rules                  | Local model picks from what the rules allow |
| Conversations between residents                       | Prepared lines                 | Local model writes the words                |

Everything a resident says or decides is marked so you can tell a model from a rule.

**Limits of the live site**

- **Hosted AI is for visitors 18 or older.** The site asks once. Until you say yes, or if you say no, written rules
  answer and nothing is sent to the hosted model.
- Hosted answers are limited to **80 a day for all visitors together**, 10 for each visitor and 4 a minute. It runs
  on a free plan. When the allowance is used up, written rules and prepared lines answer instead.
- The model can repeat itself, embellish or misunderstand, especially in Hindi and Hinglish.
- **Voice Calling: Coming Soon.** The call buttons are switched off, and the microphone is not used.

## Technology

React 19 · TypeScript · Vite · three.js with React Three Fiber · Tailwind CSS 4 · GSAP · Lucide icons ·
IndexedDB · Cloudflare Workers AI (hosted Llama) · Ollama (optional, local)

[ARCHITECTURE.md](ARCHITECTURE.md) explains how it fits together.

## Run it locally

You need [Node.js](https://nodejs.org) 22.18 or newer.

```bash
git clone https://github.com/yashbdev/chronoville.git
cd chronoville
npm install
npm run dev
```

Open http://localhost:5173. The simulation is at `/#/simulation`.

### With a local model (optional)

1. Install [Ollama](https://ollama.com) and start it.
2. Run `ollama pull qwen3:4b-instruct-2507-q4_K_M` (about 2.5 GB).
3. Open the simulation. The top bar changes from **AI offline** to **Local AI** within 15 seconds.

No key or account is needed, and your messages stay on your computer. It was developed on an Apple M1 with 16 GB,
where a decision takes about 4 seconds. Its Hindi is poor, so Hindi and Hinglish chat is answered by written lines.

A backup model, `ollama pull gemma3:4b` (about 3.4 GB), is used if the first one fails or is too slow. It follows
requests less well and invents more.

| Command                          | What it does                                              |
| -------------------------------- | --------------------------------------------------------- |
| `npm run dev`                    | Development server, connected to Ollama if it is running  |
| `npm run build`                  | Type check and production build in `dist/`                |
| `npm run preview`                | Serves `dist/` on http://localhost:4173                   |
| `npm test`                       | Simulation, saves, AI modes, proxy and Worker tests       |
| `npm run check`                  | Lint, format, tests, build and a check of what is shipped |
| `VITE_AI_MODE=rules npm run dev` | The app without any model                                 |

Build settings are explained in [.env.example](.env.example), the hosted model in [worker/README.md](worker/README.md),
and publishing in [DEPLOYMENT.md](DEPLOYMENT.md).

## Browsers and known limits

The 3D city needs WebGL 2. Without it the city is shown as a painting and the simulation still runs.

| Browser                                 | State                                                   |
| --------------------------------------- | ------------------------------------------------------- |
| Chrome, desktop                         | Tested, and developed in it                             |
| Safari's engine (WebKit) on the desktop | Tested at desktop and phone size; Safari itself was not |
| Phone and tablet sizes                  | Tested in emulation only, never on a real device        |
| Edge, Firefox, Android, iPhone          | Not tested yet                                          |

- Entering the city downloads about 8 MB.
- At 5x and 10x speed, residents' feet slide.
- High graphics do not reach 60 fps on an M1 at full resolution.
- Timelines cannot be merged or deleted, and an export cannot be imported again.
- A save belongs to one browser at one address. Clearing the browser's data removes it.
- The city is silent.

| What you see                              | What helps                                                                  |
| ----------------------------------------- | --------------------------------------------------------------------------- |
| The painted city instead of 3D            | Turn on hardware acceleration, then **Try 3D again**                        |
| “The 3D city is taking longer than usual” | **Load again**, or **Go on without 3D**                                     |
| It is slow                                | Settings, Graphics, **Balanced** or **Low**                                 |
| A save is damaged                         | It is rebuilt from its recorded decisions; the damaged copy is kept         |
| “Could not save”                          | Leave private browsing or free some space; **Time**, **Export** still works |
| The simulation does not open              | Reload. `chronovilleReport()` in the browser's console says how far it got  |

## Privacy

- No accounts and no cookies.
- Cities, settings and what residents remember about you stay in your browser (IndexedDB and local storage).
- On the live site, once you have said you are 18 or older, when you chat, send a resident to someone, offer a job or ask for plainer wording, what that
  needs, **including what you typed**, is sent to a language model hosted on Cloudflare. Leave out anything private.
  The saved memory about you is not sent.
- The live site counts visits and page speed with
  [Cloudflare Web Analytics](DEPLOYMENT.md#visit-statistics). What you type and your saved cities are not part of it.
- With Ollama on your own computer, messages stay there.
- Full pages: [Privacy Policy](https://yashbdev.github.io/chronoville/privacy.html), [Terms](https://yashbdev.github.io/chronoville/terms.html), [Contact](https://yashbdev.github.io/chronoville/contact.html).

## Credits

- People: [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) (MIT), modified
- Tree and stone textures: [Poly Haven](https://polyhaven.com) (CC0)
- Typeface: Manrope ([SIL Open Font License](public/fonts/manrope-OFL.txt))
- Built with Llama: hosted answers use Meta's Llama 3.3
  ([licence](https://www.llama.com/llama3_3/license/), [use policy](https://www.llama.com/llama3_3/use-policy/))
- Some artwork was made with AI, and rights in it are not all verified

The full record is in [CREDITS.md](CREDITS.md) and [public/CREDITS.md](public/CREDITS.md). Changes are listed in
[CHANGELOG.md](CHANGELOG.md).

## Licence

No licence for reuse of this project's code or artwork has been chosen yet. Third-party parts keep their own
licences, listed above and in the credits.

Designed and developed by Yash.
