/**
 * Decides when a resident is asked something, asks the model one request at a
 * time, and hands only checked answers to the simulation.
 */
import type { PersonId } from '../../data/people';
import { allowedActions, canDecide, decidedOn } from '../sim/choices';
import { dayOf } from '../sim/calendar';
import { agentOf, type Answer } from '../sim/engine';
import type { Explained, Simulation } from '../sim/simulation';
import { mindFor } from '../sim/context';
import { TALKS_PER_DAY, openingFor, type Opening, type Talk } from '../sim/social';
import { jobById, type JobId, type OfferAnswer } from '../sim/jobs';
import { offerRequest, ruleOffer, validateOffer } from './offer';
import { BusyError, complete, fetchStatus, type Message, type Status } from './client';
import { MODE, type AiMode } from './mode';
import { chatRequest, decisionRequest, MAX_INPUT } from './prompts';
import type { Wording } from '../sim/paper';
import { AT_ONCE, paperRequest, validatePaper } from './paper';
import { EXPLAIN_AT_ONCE, explainRequest, sourceOf, validateExplain } from './explain';
import type { Statement } from '../sim/explain';
import { createQueue, PRIORITY } from './queue';
import { choiceFor, dueResident, ruleDecision, ruleReply } from './rules';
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
  private checkedAt = 0;
  private sim: Simulation;

  constructor(sim: Simulation, mode: AiMode = MODE) {
    this.sim = sim;
    this.mode = mode;
    this.status = mode === 'rules' ? 'offline' : 'checking';
    this.place = this.here();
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
      this.consider();
    });
    this.timer = setInterval(() => {
      if (Date.now() - this.checkedAt > RETRY[this.mode] && !this.thinking) void this.check();
    }, 5000);
  }
  stop() {
    clearInterval(this.timer);
    this.unwatch?.();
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
  }

  async check() {
    if (this.mode === 'rules') return;
    this.checkedAt = Date.now();
    const status = await fetchStatus();
    if (status === this.status) return;
    this.status = status;
    this.changed();
  }

  get online() {
    return this.enabled && this.status === 'ready';
  }
  /** Whether it is worth asking for something the visitor wants, even before the first check. */
  private get askable() {
    return this.enabled && (this.status === 'ready' || this.status === 'checking');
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

  /** A conversation. It is written down, and changes nothing else. */
  async talk(id: PersonId, input: string) {
    const sim = this.sim;
    const text = input.trim().slice(0, MAX_INPUT);
    if (!text || this.replying.has(id) || !sim.atPresent) return;
    const history = sim.chatsWith(id);
    const { messages, format } = chatRequest(sim.state, id, history, text);
    const asked = this.here();
    const { signal } = this.scope;
    sim.say({ who: id, from: 'you', text });
    this.replying.add(id);
    this.ambient?.abort();
    this.changed();
    let reply: string | null = null;
    if (this.askable) {
      try {
        const answer = await this.queue.add(
          () => this.patiently(messages, format, signal),
          PRIORITY.chat
        );
        this.stats.lastMs = answer.ms;
        reply = validateReply(answer.content);
        if (!reply) this.stats.rejected += 1;
      } catch {
        if (!signal.aborted) {
          this.stats.failed += 1;
          await this.check();
        }
      }
    }
    this.replying.delete(id);
    if (this.here() === asked)
      sim.say({
        who: id,
        from: 'them',
        text:
          reply ??
          // Where a model was expected, say that it was not the one who answered.
          (this.mode === 'local' && this.enabled ? '(Local AI is unavailable.) ' : '') +
            ruleReply(sim.state, id, text),
        source: reply ? 'ai' : 'rules',
      });
    else this.stats.stale += 1;
    this.changed();
  }
}
