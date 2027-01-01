/**
 * Decides when a resident is asked something, asks the model one request at a
 * time, and hands only checked answers to the simulation.
 */
import { features } from '../features';
import type { PersonId } from '../../data/people';
import { feeling, followUp } from './followup';
import { placeName } from '../sim/growth';
import { allowedActions, canDecide, decidedOn } from '../sim/choices';
import { clock, DAY, dayOf } from '../sim/calendar';
import { agentOf, type Answer } from '../sim/engine';
import type { Explained, Simulation } from '../sim/simulation';
import { mindFor } from '../sim/context';
import { TALKS_PER_DAY, openingFor, type Opening, type Talk } from '../sim/social';
import { jobById, type JobId, type OfferAnswer } from '../sim/jobs';
import {
  findPeople,
  findPlace,
  langOf,
  saysNoLanguage,
  parseCommand,
  parseSequence,
  resolve,
  wordsOf,
  type Parsed,
  type Pending,
  type When,
  sameAgain,
} from './command';
import { mayAct, speechOf } from './understand';
import { aboutMe, asksAboutMe, asksToForget, factsIn } from './user';
import { dropsCallback, spelledOut, visitorMatter } from './visitor';
import type { Lang } from '../sim/actions';
import {
  asksPlans,
  converseRequest,
  fallback,
  feltOn,
  fits,
  justSaid,
  noted,
  plansAnswer,
  relationship,
  whole,
} from './conversation';
import { inflect } from '../../data/profiles';
import { actOf, chatLine } from './smalltalk';
import { noteText } from './taskText';
import { spokenTime } from './when';
import type { Request } from './command';
import { isLater, isUnfinished, type TaskSpec } from '../sim/tasks';
import { intentRequest, readsLikeRequest, validateIntent } from './intent';
import {
  asksFeelings,
  asksIfKnown,
  asksThePast,
  asksWhyChanged,
  claimsAnEvent,
  claimsAPromise,
  claimsAMemory,
  recall,
  standing,
  whyChanged,
} from './records';
import { personById } from '../../data/people';
import { isActive, taskById, taskOf } from '../sim/tasks';
import { ruleAnswer, taskRequest, validateAnswer } from './task';
import { plansOf, planText } from '../sim/life';
import { offerRequest, ruleOffer, validateOffer } from './offer';
import { onAge, readAge } from './age';
import { BusyError, complete, fetchStatus, type Message, type Status } from './client';
import { MODE, type AiMode } from './mode';
import { decisionRequest, MAX_INPUT } from './prompts';
import type { Wording } from '../sim/paper';
import { AT_ONCE, paperRequest, validatePaper } from './paper';
import { EXPLAIN_AT_ONCE, explainRequest, sourceOf, validateExplain } from './explain';
import type { Statement } from '../sim/explain';
import { createQueue, PRIORITY } from './queue';

/** How long before a time set, a resident sets out to be there. */
const TRAVEL = 40;
import { choiceFor, dueResident, ruleDecision, recorded, ruleReply } from './rules';
import { ruleLines, talkRequest, validateTalk } from './talk';
import { validateDecision, validateReply } from './validate';

/** Above this speed the town outruns the model, so the rules decide. */
const FAST = 2;
/** Simulated minutes a resident waits for the model before the rules step in. */
const PATIENCE = 60;
const RETRY = { local: 15_000, public: 300_000, rules: Infinity };
/** Drawing and thinking share one graphics chip, so on arrival the city goes first: milliseconds. */
const SETTLE = 12_000;
/** Simulated minutes after which a resident is asked all the same. */
const LONG_ENOUGH = 20;
/** Real time a resident waits on the model for an answer to a request. */
const ANSWER_WITHIN = 45_000;

export class AiService {
  status: Status;
  readonly mode: AiMode;
  enabled = true;
  thinking: PersonId | null = null;
  /** Job offers being thought over. */
  considering = new Set<JobId>();
  /** Days whose newspaper is being worded, and what became of the latest. */
  wording = new Set<number>();
  worded: { day: number; kept: number; of: number } | null = null;
  /** Explanations being worded, and how many sentences of the latest could be used. */
  explaining = new Map<string, number>();
  explained: { key: string; kept: number; of: number } | null = null;
  /** Residents whose chat reply is on its way. */
  replying = new Set<PersonId>();
  readonly stats = {
    decisions: 0,
    talks: 0,
    rejected: 0,
    stale: 0,
    failed: 0,
    lastMs: 0,
    /** The last answer came from the second model on this computer. */
    backup: false,
    rules: 0,
  };
  talksPerDay = TALKS_PER_DAY;
  /** A conversation being written, which a chat may interrupt. */
  private ambient: AbortController | null = null;
  /** Cancelled whenever the visitor goes to another moment, timeline or city. */
  private scope = new AbortController();
  private place = '';
  private quietUntil = 0;
  private restUntil = 0;
  version = 0;
  private queue = createQueue();
  private listeners = new Set<() => void>();
  private timer: ReturnType<typeof setInterval> | undefined;
  private unwatch: (() => void) | undefined;
  private unask: (() => void) | undefined;
  private checkedAt = 0;
  private sim: Simulation;

  constructor(sim: Simulation, mode: AiMode = MODE) {
    this.sim = sim;
    this.mode = mode;
    this.status = mode === 'rules' || this.barred ? 'offline' : 'checking';
    this.place = this.here();
  }

  /**
   * The hosted model is for adults who want it: until the visitor has said they are 18 or older, and
   * while they have it switched off, it is not so much as asked whether it is there.
   */
  get barred() {
    return this.mode === 'public' && (!this.enabled || readAge() !== 'adult');
  }
  /** Brings the state into line after the visitor changed their mind about the hosted model. */
  private reconsider() {
    if (this.mode !== 'public') return;
    if (this.barred) {
      // Whatever is on its way is given up, and answered by the rules instead.
      this.ambient?.abort();
      this.scope.abort();
      this.scope = new AbortController();
      this.status = 'offline';
    } else if (this.status === 'offline') {
      this.status = 'checking';
      if (this.timer !== undefined) void this.check();
    }
    this.changed();
  }

  private here() {
    const { world, jumps } = this.sim;
    return `${world.id} ${world.active} ${jumps}`;
  }
  /** What was asked in another place must neither answer here nor keep the model busy. */
  private leave() {
    const here = this.here();
    if (here === this.place) return;
    this.place = here;
    this.worded = null;
    this.scope.abort();
    this.scope = new AbortController();
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  getVersion = () => this.version;
  private changed() {
    this.version += 1;
    this.listeners.forEach((l) => l());
  }

  start() {
    this.rest(SETTLE);
    void this.check();
    this.leave();
    this.unwatch = this.sim.subscribe(() => {
      this.leave();
      this.answerTasks();
      this.consider();
    });
    // A story loaded with someone already waiting for an answer.
    this.answerTasks();
    this.unask = onAge(() => this.reconsider());
    this.timer = setInterval(() => {
      if (Date.now() - this.checkedAt > RETRY[this.mode] && !this.thinking) void this.check();
    }, 5000);
  }
  stop() {
    clearInterval(this.timer);
    this.timer = undefined;
    this.unwatch?.();
    this.unask?.();
  }

  /**
   * Holds back the next question to the model for a moment, while the view has to move smoothly.
   * Chats, job offers and the rules never wait for this.
   */
  rest(ms: number) {
    this.restUntil = Math.max(this.restUntil, performance.now() + ms);
  }
  private get resting() {
    return performance.now() < this.restUntil;
  }

  setEnabled(on: boolean) {
    if (this.enabled === on) return;
    this.enabled = on;
    this.changed();
    this.reconsider();
  }

  async check() {
    if (this.mode === 'rules' || this.barred) return;
    this.checkedAt = Date.now();
    const status = await fetchStatus();
    // Said no while the answer was on its way.
    if (this.barred || status === this.status) return;
    this.status = status;
    this.changed();
  }

  get online() {
    return this.enabled && !this.barred && this.status === 'ready';
  }
  /** Whether it is worth asking for something the visitor wants, even before the first check. */
  private get askable() {
    return this.enabled && !this.barred && (this.status === 'ready' || this.status === 'checking');
  }
  /**
   * Whether residents ask for themselves. The hosted model has few free answers a day, so there it is
   * kept for what a visitor asks for, and the daily choices and small talk go by the rules.
   */
  private get unprompted() {
    return this.online && this.mode === 'local';
  }

  /** Looks for a resident whose turn has come. Cheap enough to run on every change. */
  private consider() {
    const sim = this.sim;
    if (!sim.playing || !sim.atPresent || this.thinking) return;
    const due = dueResident(sim.state);
    if (!due) return this.considerTalk();
    const choice = choiceFor(sim.state, due.id);
    const useRules = !this.unprompted || sim.speed > FAST || due.waited > PATIENCE;
    if (useRules) {
      // Before the first status check returns, wait rather than guess.
      if (this.status === 'checking' && due.waited <= PATIENCE) return;
      this.stats.rules += 1;
      sim.decide(ruleDecision(sim.state, due.id, choice));
      return;
    }
    if (this.resting && due.waited < LONG_ENOUGH) return;
    if (this.queue.idle) void this.ask(due.id);
  }

  /** Conversations wait until no resident is waiting to decide. */
  private considerTalk() {
    const sim = this.sim;
    if (sim.state.minute < this.quietUntil && this.quietUntil - sim.state.minute <= 30) return;
    const opening = openingFor(sim.state, this.talksPerDay);
    if (!opening) return;
    if (!this.unprompted || sim.speed > FAST) {
      if (this.status !== 'checking') this.record(opening, ruleLines(opening, sim.state), 'rules');
      return;
    }
    if (this.queue.idle && !this.resting) void this.converse(opening);
  }

  private record(opening: Opening, lines: Talk['lines'], source: Talk['source']) {
    const { a, b, topic, tone } = opening;
    const id = `t${this.sim.state.minute}-${a}-${b}`;
    const done = this.sim.talk({ id, with: [a, b], topic, tone, lines, source });
    if (done && source === 'ai') this.stats.talks += 1;
    else if (done) this.stats.rules += 1;
    return done;
  }

  async converse(opening: Opening) {
    const sim = this.sim;
    const { messages, format } = talkRequest(sim.state, opening);
    const asked = this.token();
    const { signal } = this.scope;
    const stop = (this.ambient = new AbortController());
    this.thinking = opening.a;
    this.changed();
    let lines: Talk['lines'] | null = null;
    let failed = false;
    try {
      const reply = await this.queue.add(
        () => complete(messages, format, AbortSignal.any([stop.signal, signal])),
        PRIORITY.talk
      );
      this.stats.lastMs = reply.ms;
      this.stats.backup = !!reply.backup;
      lines = validateTalk(reply.content, sim.state, opening);
      if (!lines) this.stats.rejected += 1;
    } catch (error) {
      failed = true;
      if (!stop.signal.aborted && !signal.aborted && !(error instanceof BusyError)) {
        this.stats.failed += 1;
        await this.check();
      }
    }
    this.ambient = null;
    this.thinking = null;
    // Interrupted, overtaken or walked apart: drop it and try again later.
    const kept =
      !stop.signal.aborted &&
      asked.holds() &&
      this.record(
        opening,
        lines ?? ruleLines(opening, sim.state),
        lines && !failed ? 'ai' : 'rules'
      );
    if (!kept) {
      this.stats.stale += 1;
      this.quietUntil = sim.state.minute + 30;
    }
    this.changed();
  }

  /** Where a question was asked. An answer for anywhere else is thrown away. */
  private token() {
    const sim = this.sim;
    const at = {
      world: sim.world.id,
      timeline: sim.world.active,
      jumps: sim.jumps,
      minute: sim.state.minute,
    };
    return {
      holds: () =>
        sim.world.id === at.world &&
        sim.world.active === at.timeline &&
        sim.jumps === at.jumps &&
        sim.state.minute >= at.minute &&
        sim.atPresent,
    };
  }

  /** The proxy takes one request at a time; a just-cancelled one may still be closing. */
  private async patiently(messages: Message[], format: object, cancel: AbortSignal) {
    for (let tries = 0; ; tries++) {
      try {
        cancel.throwIfAborted();
        return await complete(messages, format, cancel);
      } catch (error) {
        if (!(error instanceof BusyError) || tries >= 20) throw error;
        await new Promise((r) => setTimeout(r, 400));
      }
    }
  }

  /** Asks the model about one resident. Falls back to the rules if it fails. */
  async ask(id: PersonId) {
    const sim = this.sim;
    const choice = choiceFor(sim.state, id);
    const open = allowedActions(agentOf(sim.state, id), choice);
    const { messages, format } = decisionRequest(sim.state, id, choice, open);
    const asked = this.token();
    const { signal } = this.scope;
    const because = mindFor(sim.state, id, choice).notes;
    this.thinking = id;
    this.changed();
    let answer: Answer | null = null;
    try {
      const reply = await this.queue.add(() => complete(messages, format, signal));
      this.stats.lastMs = reply.ms;
      this.stats.backup = !!reply.backup;
      answer = validateDecision(reply.content, id, choice, open);
      if (answer) answer.because = because;
      if (!answer) this.stats.rejected += 1;
    } catch (error) {
      if (!signal.aborted && !(error instanceof BusyError)) {
        this.stats.failed += 1;
        await this.check();
      }
    }
    this.thinking = null;
    const a = asked.holds() ? agentOf(sim.state, id) : null;
    if (!a || decidedOn(a, dayOf(sim.state.minute))) this.stats.stale += 1;
    else if (canDecide(a)) {
      // The town moved on while the model thought: check the action is still open.
      if (
        answer &&
        allowedActions(a, choice).some((x) => x.id === answer.action) &&
        sim.decide(answer)
      )
        this.stats.decisions += 1;
      else if (!answer) {
        this.stats.rules += 1;
        sim.decide(ruleDecision(sim.state, id, choice));
      }
    }
    this.changed();
  }

  /**
   * Puts a job offer to its resident. The answer comes from the model, or from
   * the rules if it cannot be had, and is recorded once.
   */
  async offer(id: JobId) {
    const sim = this.sim;
    if (this.considering.has(id) || !sim.atPresent || !sim.offerOpen(id)) return;
    const asked = this.token();
    const { signal } = this.scope;
    const { messages, format } = offerRequest(sim.state, id);
    this.considering.add(id);
    this.ambient?.abort();
    this.changed();
    let answer: OfferAnswer | null = null;
    if (this.askable) {
      try {
        const reply = await this.queue.add(
          () => this.patiently(messages, format, signal),
          PRIORITY.chat
        );
        this.stats.lastMs = reply.ms;
        this.stats.backup = !!reply.backup;
        answer = validateOffer(reply.content, sim.state, id);
        if (!answer) this.stats.rejected += 1;
      } catch {
        if (!signal.aborted) {
          this.stats.failed += 1;
          await this.check();
        }
      }
    }
    this.considering.delete(id);
    // After a rewind or a change of timeline the offer is simply still open.
    if (!asked.holds() || !sim.answerOffer(answer ?? ruleOffer(sim.state, jobById(id).id)))
      this.stats.stale += 1;
    this.changed();
  }

  /**
   * Words a finished day's newspaper. Only sentences that keep to their events are used; without the
   * model, or without one that will do, the paper stays exactly as it was recorded.
   */
  async word(day: number) {
    const sim = this.sim;
    const edition = sim.edition(day);
    if (this.wording.has(day) || edition.draft || !edition.stories.length || !this.online) return;
    const { signal } = this.scope;
    this.wording.add(day);
    this.worded = null;
    this.ambient?.abort();
    this.changed();
    try {
      const words: Wording[] = [];
      const ask = async (stories: typeof edition.stories) => {
        const { messages, format } = paperRequest(stories);
        const reply = await this.queue.add(
          () => this.patiently(messages, format, signal),
          PRIORITY.chat
        );
        this.stats.lastMs = reply.ms;
        this.stats.backup = !!reply.backup;
        words.push(...validatePaper(reply.content, stories));
      };
      for (let i = 0; i < edition.stories.length; i += AT_ONCE)
        await ask(edition.stories.slice(i, i + AT_ONCE));
      // Whatever did not work out gets one more try, by itself.
      for (const s of edition.stories)
        if (!words.some((w) => w.of === s.source.text)) await ask([s]);
      this.stats.rejected += edition.stories.length - words.length;
      // The timeline and moment it was written for have to be the ones on show.
      if (signal.aborted) this.stats.stale += 1;
      else {
        sim.print(day, words);
        this.worded = { day, kept: words.length, of: edition.stories.length };
      }
    } catch {
      if (signal.aborted) this.stats.stale += 1;
      else {
        this.stats.failed += 1;
        await this.check();
      }
    }
    this.wording.delete(day);
    this.changed();
  }

  /**
   * Says an explanation more plainly. Every sentence is checked against its own record; the ones that
   * do not hold stay as they were worked out. Kept under a key that names those records.
   */
  async explain(key: string, said: ReadonlyArray<Statement>, names: ReadonlyArray<string>) {
    if (this.explaining.has(key) || !this.online) return;
    const { signal } = this.scope;
    this.explaining.set(key, 0);
    this.explained = null;
    this.ambient?.abort();
    this.changed();
    try {
      const words: Explained['words'] = [];
      // One source code may stand under several notes, so each goes out under its own number too.
      const all = said.map((statement, i) => ({
        statement,
        source: `${i + 1}:${sourceOf(statement, i)}`,
      }));
      const ask = async (items: typeof all) => {
        const { messages, format } = explainRequest(items);
        const reply = await this.queue.add(
          () => this.patiently(messages, format, signal),
          PRIORITY.chat
        );
        this.stats.lastMs = reply.ms;
        this.stats.backup = !!reply.backup;
        words.push(...validateExplain(reply.content, items, names));
        // Each sentence is shown as soon as it has passed, unless the visitor has left meanwhile.
        if (words.length && !signal.aborted) this.sim.keepExplanation({ key, words: [...words] });
      };
      for (let i = 0; i < all.length; i += EXPLAIN_AT_ONCE) {
        this.explaining.set(key, i);
        this.changed();
        await ask(all.slice(i, i + EXPLAIN_AT_ONCE));
      }
      this.stats.rejected += all.length - words.length;
      if (signal.aborted) this.stats.stale += 1;
      else this.explained = { key, kept: words.length, of: all.length };
    } catch {
      if (signal.aborted) this.stats.stale += 1;
      else {
        this.stats.failed += 1;
        await this.check();
      }
    }
    this.explaining.delete(key);
    this.changed();
  }

  /** Requests whose answer is being fetched. */
  private answering = new Set<string>();

  /** Anyone who has walked up to someone and is waiting gets their answer. */
  private answerTasks() {
    if (!this.sim.atPresent) return;
    for (const task of this.sim.state.tasks ?? [])
      if (task.ready && isActive(task)) void this.answer(task.id);
  }

  /**
   * Asks the other person, once. The model words the answer and picks from the answers open to them;
   * if it cannot be had, the written rules do. Either way it is recorded, and replays as it was.
   */
  async answer(id: string) {
    const sim = this.sim;
    const asked = this.here();
    const key = `${asked} ${id}`;
    const task = taskById(sim.state, id);
    if (!task?.ready || this.answering.has(key)) return;
    this.answering.add(key);
    const { signal } = this.scope;
    let talk: Talk | null = null;
    if (this.askable) {
      const { messages, format } = taskRequest(sim.state, task);
      this.thinking = task.to!;
      this.ambient?.abort();
      this.changed();
      // Those two are standing there: past this, the written rules answer.
      const until = AbortSignal.any([signal, AbortSignal.timeout(ANSWER_WITHIN)]);
      try {
        const reply = await this.queue.add(
          () => this.patiently(messages, format, until),
          PRIORITY.chat
        );
        this.stats.lastMs = reply.ms;
        this.stats.backup = !!reply.backup;
        talk = validateAnswer(sim.state, reply.content, task);
        if (!talk) this.stats.rejected += 1;
      } catch {
        if (!signal.aborted) {
          this.stats.failed += 1;
          await this.check();
        }
      }
      this.thinking = null;
    }
    // Cancelled, rewound or branched away meanwhile: the answer belongs nowhere.
    const still = this.here() === asked ? taskById(sim.state, id) : undefined;
    if (!still?.ready || !sim.talk(talk ?? ruleAnswer(sim.state, still))) this.stats.stale += 1;
    this.answering.delete(key);
    this.changed();
  }

  /** Whom the chat with this resident was last about, and anything still unanswered. */
  private context(id: PersonId) {
    const sim = this.sim;
    const chats = sim.chatsWith(id);
    const pending = chats.at(-1)?.pending;
    const asked = (sim.state.tasks ?? []).filter((t) => t.who === id && t.to).at(-1);
    let last = asked?.to;
    for (const chat of chats.filter((c) => c.from === 'you').slice(-4)) {
      if (asked && chat.minute < asked.started) continue;
      const named = findPeople(sim.state, wordsOf(chat.text), id)[0];
      if (named) last = named.id;
    }
    return { last, pending };
  }

  /** A request as it is recorded, with its times turned into minutes of the town. */
  private spec(tid: string, id: PersonId, asked: Request, text: string): TaskSpec {
    const now = this.sim.state.minute;
    const { action, to, place, words, subject, when, ifBusy, due, via, onlyIf } = asked;
    // A meeting is asked about now. Anything else set for a time is begun early enough to get there.
    const after =
      due !== undefined
        ? to && place
          ? undefined
          : Math.max(now, due - (via ? 0 : TRAVEL))
        : when && timeOf(now, when);
    return {
      id: tid,
      who: id,
      action,
      to,
      place,
      words,
      subject,
      lang: langOf(text),
      ...(after !== undefined && after > now && { after }),
      ...(ifBusy && { ifBusy: timeOf(now, ifBusy) }),
      ...(due !== undefined && { due }),
      ...(via && { via }),
      ...(onlyIf && { onlyIf }),
    };
  }

  /** Carries out what a chat message asks for, and says so. */
  private command(id: PersonId, text: string, asked: Parsed, byModel = false) {
    const sim = this.sim;
    const lang = langOf(text);
    const say = (en: string, hinglish: string, hi: string, pending?: Pending) =>
      sim.say({
        who: id,
        from: 'them',
        text: lang === 'en' ? en : inflect(lang === 'hi' ? hi : hinglish, id),
        // The words are written ones even where the model worked out what was meant.
        source: byModel ? 'assisted' : 'rules',
        ...(pending && { pending }),
      });

    if (asked.kind === 'cancel') {
      const current = taskOf(sim.state, id);
      // “Stop” means the whole list, and anything set for later if there is nothing else.
      const open = (sim.state.tasks ?? []).filter((t) => t.who === id && isUnfinished(t));
      const planned = plansOf(sim.state, id)
        .filter((p) => p.who === id && p.status !== 'done' && p.status !== 'cancelled')
        .sort(
          (a, b) => Number(b.kind === 'followup') - Number(a.kind === 'followup') || a.at - b.at
        )[0];
      const chain = current ? open.filter((t) => !isLater(sim.state, t)) : open;
      // The last first, so that none of them gets its turn in between.
      if (chain.length && [...chain].reverse().every((t) => sim.order({ cancel: t.id })))
        say(
          chain.length > 1
            ? `All right, I will leave all ${chain.length}.`
            : 'All right, I will leave it.',
          chain.length > 1
            ? `Theek hai, saare ${chain.length} kaam chhod diye.`
            : 'Theek hai, rehne {deta|deti} hoon.',
          chain.length > 1 ? `ठीक है, सारे ${chain.length} काम छोड़ दिए।` : 'ठीक है, रहने {देता|देती} हूँ।'
        );
      else if (planned && sim.order({ unplan: planned.id }))
        say(
          `All right, I will drop it: ${planText(sim.state, planned, id)}.`,
          `Theek hai, woh plan chhod {deta|deti} hoon: ${planText(sim.state, planned, id)}.`,
          `ठीक है, वह योजना छोड़ {देता|देती} हूँ: ${planText(sim.state, planned, id)}।`
        );
      else
        say(
          'I am not doing anything for you just now.',
          'Abhi koi kaam chal nahi raha.',
          'अभी कोई काम चल नहीं रहा।'
        );
      return;
    }
    if (asked.kind === 'clarify') {
      const who = asked.to ? personById(asked.to).name : undefined;
      const pending = { to: asked.to, action: asked.action, words: asked.words };
      if (asked.about === 'who' || !who)
        say(
          'Who do you mean? Tell me the name.',
          'Kiski baat kar rahe ho? Naam batao.',
          'किसकी बात है? नाम बताओ।',
          pending
        );
      else
        say(
          `What do you mean for ${who}: a romantic proposal, a job offer, a business proposal, or an invitation for coffee?`,
          `${who} se kya kehna hai: romantic proposal, job offer, business proposal, ya coffee ka invitation?`,
          `${who} से क्या कहना है: प्यार का प्रस्ताव, नौकरी, बिज़नेस, या कॉफ़ी का न्योता?`,
          pending
        );
      return;
    }
    if (asked.kind === 'later') {
      const before = (sim.state.tasks ?? []).filter((t) => t.who === id && t.to).at(-1);
      const at = timeOf(sim.state.minute, asked.when);
      // Once an answer other than “later” has been given, there is nothing to go back for.
      const open = !!before && (isActive(before) || before.verdict === 'postpone' || !before.reply);
      if (before && !open) {
        const them = personById(before.to!).name;
        say(
          `${them} has already answered, so there is nothing to go back for.`,
          `${them} ne jawab de diya hai, dobara jaane ki zaroorat nahi.`,
          `${them} ने जवाब दे दिया है, दोबारा जाने की ज़रूरत नहीं।`
        );
      } else if (before && sim.order({ retry: { id: before.id, at } })) {
        const them = personById(before.to!).name;
        say(
          `All right. If ${them} is busy, I will go again at ${clock(at)}.`,
          `Theek hai. ${them} busy mile toh ${clock(at)} par phir {jaunga|jaungi}.`,
          `ठीक है। ${them} व्यस्त मिले तो ${clock(at)} पर फिर {जाऊँगा|जाऊँगी}।`
        );
      } else
        say(
          'Go where, or to see whom?',
          'Kahan jaana hai, ya kisse milna hai?',
          'कहाँ जाना है, या किससे मिलना है?'
        );
      return;
    }

    if (
      asked.kind === 'unclear' &&
      /\blibrary\b|pustakalay|लाइब्रेरी|पुस्तकालय/i.test(asked.part) &&
      !Object.values(sim.state.built ?? {}).some((b) => b.model === 'library')
    ) {
      say(
        'There is no library in town yet, so I have not started any of it.',
        'Shehar mein abhi library bani hi nahi hai, isliye maine kuch shuru nahi kiya.',
        'शहर में अभी लाइब्रेरी बनी ही नहीं है, इसलिए मैंने कुछ शुरू नहीं किया।'
      );
      return;
    }
    if (asked.kind === 'unclear') {
      say(
        `I did not understand “${asked.part}”, so I have not started any of it. Could you say that part again?`,
        `“${asked.part}” mujhe samajh nahi aaya, isliye abhi kuch shuru nahi kiya. Woh hissa dobara bataoge?`,
        `“${asked.part}” मुझे समझ नहीं आया, इसलिए अभी कुछ शुरू नहीं किया। वह हिस्सा दोबारा बताओगे?`
      );
      return;
    }
    if (asked.kind === 'sequence') {
      let before: string | undefined;
      for (const [i, step] of asked.steps.entries()) {
        const sid = `k${sim.state.minute}-${sim.state.seq}-${sim.timeline.commands.length}-${id}-${i}`;
        const spec = this.spec(sid, id, step, text);
        if (!sim.order({ start: { ...spec, ...(before && { follows: before }) } }))
          return say('I cannot do that now.', 'Abhi yeh nahi ho sakta.', 'अभी यह नहीं हो सकता।');
        before = sid;
      }
      say(
        `All right, ${asked.steps.length} things, in that order.`,
        `Theek hai, ${asked.steps.length} kaam hain, isi order mein.`,
        `ठीक है, ${asked.steps.length} काम हैं, इसी क्रम में।`
      );
      if (!sim.playing) sim.setPlaying(true);
      return;
    }

    const { action, to, place, words, subject, when, ifBusy, due, via } = asked;
    const tid = `k${sim.state.minute}-${sim.state.seq}-${sim.timeline.commands.length}-${id}`;
    const start = this.spec(
      tid,
      id,
      { action, to, place, words, subject, when, ifBusy, due, via },
      text
    );
    if (!sim.order({ start }))
      return say('I cannot do that now.', 'Abhi yeh nahi ho sakta.', 'अभी यह नहीं हो सकता।');
    const task = taskById(sim.state, tid)!;
    const them = task.to ? personById(task.to).name : '';
    // A message to be passed on is read back, so that it is clear which one is being taken.
    const passed = action === 'tell' && words ? words : '';
    const reply = (en: string, hinglish: string, hi: string) =>
      say(
        passed ? `${en} The message: “${passed}”.` : en,
        passed ? `${hinglish} Message: “${passed}”.` : hinglish,
        passed ? `${hi} संदेश: “${passed}”।` : hi
      );
    // The card under the message carries the details; the words only acknowledge. A meeting set
    // ahead is said back with its time and place, so that a misread one is noticed.
    if (via && task.status === 'walking' && task.due !== undefined && task.place) {
      const where = placeName(sim.state, task.place);
      const at = (l: 'en' | 'hinglish' | 'hi') => spokenTime(sim.state.minute, task.due!, l);
      reply(
        `Sure, ${via === 'phone' ? 'calling' : 'messaging'} ${them} now to ask about ${where}, ${at('en')}.`,
        `Theek hai, ${them} se ${at('hinglish')} ${where} par milne ka {poochta|poochti} hoon.`,
        `ठीक है, ${them} से ${at('hi')} ${where} पर मिलने का {पूछता|पूछती} हूँ।`
      );
    } else if (via && task.status === 'walking')
      reply(
        via === 'phone' ? `Sure, calling ${them} now.` : `Sure, messaging ${them} now.`,
        via === 'phone'
          ? `Theek hai, abhi ${them} ko call {lagata|lagati} hoon.`
          : `Theek hai, ${them} ko message {bhejta|bhejti} hoon.`,
        via === 'phone'
          ? `ठीक है, अभी ${them} को कॉल {लगाता|लगाती} हूँ।`
          : `ठीक है, ${them} को संदेश {भेजता|भेजती} हूँ।`
      );
    else if (task.status === 'walking')
      reply(
        `Sure. ${task.note}`,
        them
          ? `Theek hai, ${them} ke paas nikal {raha|rahi} hoon.`
          : 'Theek hai, nikal {raha|rahi} hoon.',
        them ? `ठीक है, ${them} के पास निकल {रहा|रही} हूँ।` : 'ठीक है, निकल {रहा|रही} हूँ।'
      );
    else if (task.status === 'waiting' && task.after !== undefined)
      reply(
        `All right. ${task.note}`,
        `Theek hai, ${spokenTime(sim.state.minute, task.due ?? task.after, 'hinglish')} ka yaad {rakhunga|rakhungi}.`,
        `ठीक है, ${spokenTime(sim.state.minute, task.due ?? task.after, 'hi')} का याद रखू{ँगा|ँगी}।`
      );
    else if (task.status === 'waiting')
      reply(
        `All right. ${task.note}`,
        'Abhi turant nahi ho payega, thodi der mein {karunga|karungi}.',
        'अभी तुरंत नहीं हो पाएगा, थोड़ी देर में करू{ँगा|ँगी}।'
      );
    else reply(task.note, noteText(task.note, 'hinglish', id), noteText(task.note, 'hi', id));
    // Walking takes the town's own time, so a paused town is set going.
    if (isActive(task) && !sim.playing) sim.setPlaying(true);
  }

  /** What the message asks for: by the written reading first, and the model only where that fails. */
  private understand(id: PersonId, text: string): Parsed | null | Promise<Parsed | null> {
    const sim = this.sim;
    const { last, pending } = this.context(id);
    const answered = pending && resolve(text, sim.state, id, pending);
    if (answered) return answered;
    // “Aur batao”, “chhodo, rehne do”: talk, unless someone or somewhere is named, or there is a
    // request still under way to be given up.
    const act = actOf(text);
    if (
      act &&
      !findPeople(sim.state, wordsOf(text), id).length &&
      !findPlace(sim.state, wordsOf(text)) &&
      !(act === 'neverMind' && (sim.state.tasks ?? []).some((t) => t.who === id && isUnfinished(t)))
    )
      return null;
    // Supposed, denied or merely told: nothing in it may move anyone.
    // “Actually don’t”: the thing just asked for is called off.
    if (
      /^\W*(actually |no,? |arre |wait,? )?(don'?t|mat karna|rehne do)\W*$/i.test(text) &&
      (sim.state.tasks ?? []).some((t) => t.who === id && isUnfinished(t))
    )
      return { kind: 'cancel' };
    const speech = speechOf(text);
    if (!mayAct(speech)) {
      const busy = speech === 'negated' && taskOf(sim.state, id);
      return busy ? { kind: 'cancel' } : null;
    }
    const before = (sim.state.tasks ?? []).filter((t) => t.who === id).at(-1);
    const turned = before && sameAgain(text, sim.state, id, before);
    if (turned) return turned;
    // Several things in one message are read one at a time.
    const listed = parseSequence(text, sim.state, id, last);
    if (listed) return listed;
    const written = parseCommand(text, sim.state, id, last);
    const words = wordsOf(text);
    // “Go to Kabir and …” with much more said may be asking for more than a visit.
    const thin =
      written?.kind === 'task' &&
      written.action === 'visit' &&
      written.due === undefined &&
      words.length > 6 &&
      this.askable;
    if (written && !thin) return written;
    const named = findPeople(sim.state, words, id);
    if (!written) {
      if (!(named.length || findPlace(sim.state, words))) return null;
      if (!readsLikeRequest(text) || asksThePast(text)) return null;
    }
    // It reads like a request and cannot be made out: better to ask than to guess.
    const unsure: Parsed | null =
      written ?? (named.length ? { kind: 'clarify', about: 'what', to: named[0].id } : null);
    if (!this.askable) return unsure;
    const { messages, format } = intentRequest(sim.state, id, text);
    const { signal } = this.scope;
    this.ambient?.abort();
    return this.queue
      .add(() => this.patiently(messages, format, signal), PRIORITY.chat)
      .then((reply) => {
        this.stats.lastMs = reply.ms;
        this.stats.backup = !!reply.backup;
        const meant = validateIntent(reply.content, sim.state, id, text, last);
        if (!written || written.kind !== 'task') return meant;
        // Only a reading about the same person may refine a plain visit.
        return meant?.kind === 'task' && meant.to === written.to ? meant : written;
      })
      .catch(async () => {
        if (!signal.aborted) {
          this.stats.failed += 1;
          await this.check();
        }
        return unsure;
      });
  }

  /** Whether open talk in this language goes to the model on this computer. */
  private chats(lang: Lang) {
    // The local model writes poor Hindi: in that language the written lines speak.
    return this.mode === 'local' && this.askable && lang === 'en';
  }

  /** A conversation. It is written down, and changes nothing else, unless it asks for something. */
  async talk(id: PersonId, input: string) {
    const sim = this.sim;
    const text = input.trim().slice(0, MAX_INPUT);
    if (!text || this.replying.has(id) || !sim.atPresent) return;
    const asked = this.here();
    const earlier = sim.chatsWith(id).filter((c) => c.from === 'you');
    const lang =
      saysNoLanguage(text) && earlier.length ? langOf(earlier.at(-1)!.text) : langOf(text);
    // About the visitor, and answered from the record: a call back, a promise, what was said before.
    const mine = dropsCallback(sim, id, text)
      ? ringMeNot(id, lang)
      : visitorMatter(sim, id, text, lang, this.context(id).last, this.chats(lang));
    if (mine) {
      sim.say({ who: id, from: 'you', text });
      // Written before anything is set ringing, so that it is read before the call comes.
      sim.say({ who: id, from: 'them', text: mine.text, source: mine.source });
      if (mine.call) {
        sim.phone(mine.call);
        // A promise for later needs the town's clock to be going.
        if (mine.call.do === 'later' && !sim.playing && !sim.heldFor) sim.setPlaying(true);
      }
      return this.changed();
    }
    // Read before the message joins the chat, so that an unanswered question is still the last line.
    const reading = this.understand(id, spelledOut(text));
    const history = sim.chatsWith(id);
    this.replying.add(id);
    sim.say({ who: id, from: 'you', text });
    // Waited for only where the model has to be asked: everything else happens at once.
    const order = reading instanceof Promise ? await reading : reading;
    if (order || this.here() !== asked) {
      this.replying.delete(id);
      if (this.here() !== asked) this.stats.stale += 1;
      else this.command(id, text, order!, reading instanceof Promise);
      return this.changed();
    }

    this.changed();
    const full = spelledOut(text);
    const speech = speechOf(full);
    const told = factsIn(text);
    const forget = asksToForget(text);
    const asked_ = asksAboutMe(text);
    // What the visitor said of themselves is kept, whatever else is made of the message.
    if (!forget) sim.learn(id, told);
    const moved = feltOn(speech);
    if (moved) sim.order({ felt: { who: id, emotion: moved } });
    let fact: string | null = null;
    // Taken from what the town holds, rather than a line written for the moment.
    let held = true;
    if (forget) {
      held = false;
      sim.forget(id, forget);
      fact = {
        en: 'Done. I have forgotten that.',
        hinglish: 'Theek hai, bhool gaya.',
        hi: 'ठीक है, भूल गया।',
      }[lang];
      fact =
        lang === 'en'
          ? fact
          : inflect(fact.replace('gaya', '{gaya|gayi}').replace('गया', '{गया|गई}'), id);
    } else if (justSaid(full, history, lang)) fact = justSaid(full, history, lang);
    // Said to the resident about the two of them: nothing on the town's record answers it.
    else if (OWN_WORDS.has(actOf(full)!)) fact = null;
    else if (asked_.length) fact = aboutMe(sim.factsFor(id), asked_, lang);
    // “Main kaun hoon?”, “and what is mine?”: by name, where they have given it.
    else if (
      /^(whoAmI|whatsMine)$/.test(actOf(full) ?? '') &&
      sim.factsFor(id).some((f) => f.key === 'name')
    )
      fact = aboutMe(sim.factsFor(id), ['name'], lang);
    else if (speech === 'personal' && told.length) {
      held = false;
      fact = noted(id, told, lang);
    } else if (speech !== 'emotional' && speech !== 'hypothetical') {
      const other = findPeople(sim.state, wordsOf(full), id)[0]?.id;
      fact =
        (asksWhyChanged(full) ? whyChanged(sim.state, id, lang) : null) ??
        relationship(sim.state, id, full, lang) ??
        (asksPlans(full) ? plansAnswer(sim.state, id, full, lang) : null) ??
        (other && asksIfKnown(full) ? standing(sim, id, other, lang) : null) ??
        (asksThePast(full)
          ? recall(sim, id, other, lang, /\b(yesterday|kal)\b|कल/i.test(text))
          : // A visitor has no history with them: a model would make one up, or borrow theirs.
            !other && asksFeelings(full)
            ? ruleReply(sim.state, id, full)
            : null);
    }
    // On this computer a moment the written lines know is answered by them: they are sound in all
    // three languages and never make anything up. Where someone speaks of a feeling or supposes
    // something, the lines for that come next. The local model is left the open talk, in English.
    // The hosted model is asked first, as before, and the lines stand in when it cannot answer.
    const guided = ['emotional', 'criticism', 'hypothetical', 'negated'].includes(speech);
    // With a model on hand, open talk is its to answer: the written small talk is then the reserve.
    const act = actOf(full);
    // The hosted model is asked in all three languages, but no more than the local one about what
    // the town has on record, or about what the two of them are to each other.
    const open =
      (this.mode === 'public' ? this.askable : this.chats(lang)) &&
      speech !== 'negated' &&
      !asksFacts(full) &&
      (!act || OPEN.has(act));
    const written_ = () =>
      followUp(history, id, full, lang) ??
      (lang !== 'en' && speech === 'emotional' ? feeling(history, id, full, lang) : null) ??
      lines();
    const lines = () =>
      // A trouble told is stayed with, not answered as a subject to have views on.
      // Nor is a “what if” taken for the thing itself: asking about friendship is not asking for it.
      ((actOf(full) &&
        speech !== 'hypothetical' &&
        !(speech === 'emotional' && actOf(full) === 'topic')) ||
      !guided
        ? chatLine(sim.state, id, full, lang, history)
        : null) ?? fallback(sim.state, id, speech, full, lang, history);
    // A question whose answer is on record is never put to a model, written line or not.
    const line =
      fact ??
      (open
        ? null
        : (written_() ??
          ((this.mode === 'public' || this.chats(lang)) && asksFacts(full)
            ? ruleReply(sim.state, id, full)
            : null)));
    let reply: string | null = null;
    // The local model writes poor Hindi: in that language the written lines speak.
    const scripted = this.mode === 'local' && lang !== 'en';
    if (!line && this.askable && !scripted) {
      // The hosted model is told nothing of the visitor beyond the message itself.
      const local = this.mode === 'local';
      const shown = local ? history : history.filter((c) => !factsIn(c.text).length);
      const about = local
        ? sim
            .factsFor(id)
            .filter((f) => f.key !== 'mood')
            .map((f) => `${f.key}: ${f.value}`)
            .join('; ')
        : '';
      const { messages, format } = converseRequest(sim.state, id, shown, text, lang, speech, about);
      const { signal } = this.scope;
      this.ambient?.abort();
      try {
        const answer = await this.queue.add(
          () => this.patiently(messages, format, signal),
          PRIORITY.chat
        );
        this.stats.lastMs = answer.ms;
        this.stats.backup = !!answer.backup;
        const said = validateReply(answer.content);
        reply = said && brief(whole(said));
        if (!reply) this.stats.rejected += 1;
      } catch {
        if (!signal.aborted) {
          this.stats.failed += 1;
          await this.check();
        }
      }
    }
    this.replying.delete(id);
    if (this.here() === asked) {
      // A reply that says something happened is replaced by what did.
      const invented =
        !!reply && (claimsAnEvent(reply) || claimsAPromise(reply) || claimsAMemory(reply));
      if (invented) {
        this.stats.rejected += 1;
        reply = null;
      }
      if (reply && !fits(sim.state, id, reply, text, lang, speech, history)) {
        this.stats.rejected += 1;
        reply = null;
      }
      const other = findPeople(sim.state, wordsOf(text), id)[0]?.id;
      const plain = line ?? (invented && asksThePast(text) ? recall(sim, id, other, lang) : null);
      const written =
        plain ??
        (reply
          ? null
          : ((this.mode === 'public' || open) && written_()) ||
            (lang === 'en' && recorded(sim.state, id, text)) ||
            null);
      const unsure = !written && !reply ? chatLine(sim.state, id, text, lang, history, true) : null;
      sim.say({
        who: id,
        from: 'them',
        text:
          written ??
          reply ??
          // Where a model was expected, say that it was not the one who answered.
          (this.mode === 'local' && this.enabled && this.status !== 'ready' && lang === 'en'
            ? '(Local AI is unavailable.) '
            : '') + unsure,
        source: !written && reply ? 'ai' : written && written === fact && held ? 'record' : 'rules',
      });
    } else this.stats.stale += 1;
    this.changed();
  }
}

/** What is said to a resident about the two of them, or of meeting them. */
const OWN_WORDS: ReadonlySet<string> = new Set([
  'weMet',
  'loveYou',
  'likeMe',
  'marry',
  'friend',
  'noFriend',
]);

/** The written acts that are only conversation: a model says these more naturally. */
const OPEN: ReadonlySet<string> = new Set(
  (
    'askPermission enjoyed unhelpful sorry thanks bye goodNews exam nerves sleepless lonely regret ' +
    'workload badDay tired bored advice lottery dayOff iLeave food chaiCoffee goOut matters ' +
    'explain why since meToo tellMore asleep day howAreYou greet likes topic ack pretty'
  ).split(' ')
);

/** A question whose answer the town holds: money, work, home, age, attachments. */
const asksFacts = (text: string) =>
  /\bhow (much|many|old)\b|\b(your|do you|are you|you)\b.{0,20}\b(money|savings?|income|salary|earn|job|work|live|house|home|age|name|goal|dream|partner|boyfriend|girlfriend|wife|husband|married|single|seeing|dating|rich|broke|friends?)\b/i.test(
    text
  );

/** The backup model runs on: two sentences of it are enough. */
const brief = (reply: string | null) =>
  reply && reply.length > 170
    ? (reply.match(/^(?:[^.!?]+[.!?]+\s*){1,2}/)?.[0].trim() ?? reply)
    : reply;

/** “Cancel that”, of a call that was promised. */
const ringMeNot = (who: PersonId, lang: Lang) => ({
  source: 'record' as const,
  call: { do: 'drop' as const, who },
  text: (features.voiceCalling
    ? {
        en: 'All right, I will not ring. It is cancelled.',
        hinglish: 'Theek hai, woh call cancel.',
        hi: 'ठीक है, वह कॉल रद्द।',
      }
    : {
        en: 'All right, I will not send it. It is cancelled.',
        hinglish: 'Theek hai, woh message cancel.',
        hi: 'ठीक है, वह संदेश रद्द।',
      })[lang],
});

const HOURS = { morning: 9 * 60, afternoon: 14 * 60, evening: 18 * 60 + 30, night: 20 * 60 + 30 };
/** The minute a part of the day next comes round. */
export function timeOf(now: number, when: When) {
  if (when === 'later') return now + 120;
  const day = Math.floor(now / DAY);
  if (when === 'tomorrow') return (day + 1) * DAY + HOURS.morning;
  const at = day * DAY + HOURS[when];
  return at > now ? at : at + DAY;
}
