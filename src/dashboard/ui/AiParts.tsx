/** Everything the dashboard shows about the local model. */
import { useAge } from '../ai/useAge';
import { AgeAsk, PrivacyLink } from './Age';
import { cardText } from '../ai/taskText';
import { Brain, Cpu, LocateFixed, MessageCircle, Phone, PhoneOff, Send, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import VoiceControls from './VoiceControls';
import SoonCall from './SoonCall';
import { features } from '../features';
import { personById, type PersonId } from '../../data/people';
import { currentEmotion, MAX_INPUT } from '../ai/prompts';
import type { AiService } from '../ai/service';
import { clock, dayOf } from '../sim/calendar';
import { agentOf } from '../sim/engine';
import { isActive, isLater, isUnfinished } from '../sim/tasks';
import { dial } from './dial';
import { MemoryPanel } from './MemoryPanel';
import type { Simulation } from '../sim/simulation';
import Face from './Face';
import Dialog from '../../components/common/Dialog';
import { useAi, useSim } from './useSim';

const SOURCES = {
  ai: ['AI', 'The words were written by the language model'],
  assisted: ['AI-assisted', 'The model decided or understood; the words are written ones'],
  rules: ['Rule', 'Written rules and lines, with no language model'],
  record: ['Memory', 'Taken from what the town has recorded, with no language model'],
} as const;

export const SourceTag = ({ source }: { source: keyof typeof SOURCES }) => (
  <em className="cs-source" data-source={source} title={SOURCES[source][1]}>
    {SOURCES[source][0]}
  </em>
);

export function AiStatus({ ai }: { ai: AiService }) {
  useAi(ai);
  useAge();
  const state =
    ai.mode === 'rules' ? 'rules' : !ai.enabled ? 'off' : ai.barred ? 'adults' : ai.status;
  const hosted = ai.mode === 'public';
  const label = {
    rules: 'Rule-based',
    off: 'Rules only',
    adults: 'Rules only',
    checking: 'Checking AI',
    ready: ai.thinking ? 'AI thinking' : hosted ? 'Public AI' : 'Local AI',
    'no-model': 'Model missing',
    offline: 'AI offline',
    spent: 'AI resting',
  }[state];
  const detail = {
    rules: 'Everyone here follows the city’s written rules. No language model is used.',
    off: 'AI is switched off in Settings. Rules decide.',
    adults: 'Public AI is for visitors 18 or older. Say so in a chat or in Settings to use it.',
    checking: hosted ? 'Asking whether the model is free.' : 'Looking for Ollama on this computer.',
    ready: hosted
      ? 'A hosted model answers what you ask for. Daily choices follow the rules.'
      : ai.stats.lastMs
        ? `Ollama is connected. Last answer took ${(ai.stats.lastMs / 1000).toFixed(1)} s${ai.stats.backup ? ', from the backup model' : ''}.`
        : 'Ollama is connected on this computer.',
    'no-model': 'Ollama is running but the model is not installed. Rules decide meanwhile.',
    offline: hosted
      ? 'The hosted model cannot be reached. Rules decide meanwhile.'
      : 'Ollama is not reachable. Rules decide meanwhile.',
    spent: 'Today’s free answers are used up. Rules decide until tomorrow.',
  }[state];
  return (
    <span className="cs-ai" data-state={state} data-tip={detail} aria-description={detail}>
      <Cpu aria-hidden="true" />
      <span role="status">{label}</span>
    </span>
  );
}

/** Emotion, the latest choice and why, and the way into a conversation. */
export function Mind({
  sim,
  ai,
  id,
  more,
  onChat,
}: {
  sim: Simulation;
  ai: AiService;
  id: PersonId;
  more: boolean;
  onChat: (id: PersonId) => void;
}) {
  useAi(ai);
  const [unanswered, setUnanswered] = useState('');
  const a = agentOf(sim.state, id);
  const [latest, ...earlier] = a.decisions ?? [];
  return (
    <div className="cs-mind">
      <p className="cs-emotion">
        Feeling <b>{currentEmotion(a, sim.state.minute)}</b>
        {ai.thinking === id && <span> · thinking…</span>}
      </p>
      {latest ? (
        <div className="cs-decision">
          <p>
            <SourceTag source={latest.source} /> <b>{latest.label}</b>
          </p>
          <p>“{latest.reason}”</p>
          {!!latest.because?.length && (
            <p className="cs-because">Had in mind: {latest.because.join(' ')}</p>
          )}
          <time>
            Day {dayOf(latest.minute)}, {clock(latest.minute)}
          </time>
        </div>
      ) : (
        <p className="cs-quiet">No decisions yet.</p>
      )}
      {more && earlier.length > 0 && (
        <>
          <h3>Recent decisions</h3>
          <ol className="cs-list">
            {earlier.map((d) => (
              <li key={d.minute}>
                <time>Day {dayOf(d.minute)}</time> <SourceTag source={d.source} /> {d.label}
              </li>
            ))}
          </ol>
        </>
      )}
      <button
        data-tour="chat"
        type="button"
        className="cs-btn cs-chat-open"
        onClick={() => onChat(id)}
      >
        <MessageCircle aria-hidden="true" /> Chat with Agent
      </button>
      {features.voiceCalling ? (
        <button
          type="button"
          className="cs-btn cs-chat-open"
          disabled={!sim.atPresent}
          onClick={() => setUnanswered(dial(sim, id))}
        >
          <Phone aria-hidden="true" /> Call
        </button>
      ) : (
        <SoonCall name={personById(id).name} wide />
      )}
      {unanswered && (
        <p className="cs-quiet" role="status">
          {unanswered}
        </p>
      )}
    </div>
  );
}

export function ChatDialog({
  sim,
  ai,
  id,
  onClose,
  onFollow,
  call,
  onCall,
  draft,
  onDrafted,
}: {
  sim: Simulation;
  ai: AiService;
  id: PersonId;
  onClose: () => void;
  onFollow: (id: PersonId) => void;
  /** Set while this is a telephone call rather than messages. */
  call?: { status: string; mood: string; end: () => void };
  /** Rings them instead of writing. */
  onCall?: () => void;
  /** Words put in the message box, to be looked over and sent or not. */
  draft?: string;
  onDrafted?: () => void;
}) {
  useSim(sim);
  useAi(ai);
  useAge();
  const [text, setText] = useState('');
  const [remembering, setRemembering] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const r = personById(id);
  const chats = sim.chatsWith(id);
  const waiting = ai.replying.has(id);
  const present = sim.atPresent;
  const tasks = (sim.state.tasks ?? []).filter((t) => t.who === id);
  const lines = [
    ...chats.map((chat) => ({ minute: chat.minute, chat, task: null, card: null })),
    ...tasks.map((task) => ({
      minute: task.started,
      chat: null,
      task,
      card: cardText(sim.state, task, isActive(task) && isLater(sim.state, task)),
    })),
    // A request's card follows the words that made it.
  ].sort((a, b) => a.minute - b.minute);
  const last = tasks.at(-1);
  // In the town they take out their telephone, type while answering and read otherwise.
  // On a call it is at their ear, which the call itself sees to.
  const written = !call;
  // The town is told whom the panel is with, so that the camera can frame them.
  useEffect(() => {
    sim.showChat(id, written && waiting);
    return () => sim.showChat(null);
  }, [sim, id, waiting, written]);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => field.current?.focus({ preventScroll: true }), [id]);
  const [taken, setTaken] = useState<string>();
  if (draft !== taken) {
    setTaken(draft);
    if (draft !== undefined) setText(draft);
  }
  useEffect(() => {
    if (draft === undefined) return;
    // On a touch screen the keyboard would cover what is being read.
    if (!matchMedia('(pointer: coarse)').matches) field.current?.focus({ preventScroll: true });
    onDrafted?.();
  }, [draft, onDrafted]);
  // Braces matter: newer browsers return a promise here, which is not a cleanup.
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' });
  }, [chats.length, waiting, last?.status, last?.note]);
  return (
    <Dialog
      label={call ? `Call with ${r.name}` : `Chat with ${r.name}`}
      className="cs-dock"
      docked
      onClose={onClose}
      // Nothing behind it to click: it is ended on purpose.
      onBackdrop={() => {}}
    >
      <div className="glass cs-sheet cs-chat">
        <header>
          <Face id={id} />
          <h2>{r.name}</h2>
          <AiStatus ai={ai} />
          <button
            type="button"
            className="cs-icon"
            aria-pressed={remembering}
            aria-label={`What ${r.name} remembers about you`}
            title="Memory"
            onClick={() => setRemembering((v) => !v)}
          >
            <Brain aria-hidden="true" />
          </button>
          {!call && onCall && !features.voiceCalling && <SoonCall name={r.name} />}
          {!call && onCall && features.voiceCalling && (
            <button
              type="button"
              className="cs-icon"
              disabled={!present}
              onClick={onCall}
              aria-label={`Call ${r.name}`}
              title="Call"
            >
              <Phone aria-hidden="true" />
            </button>
          )}
          {!call && (
            <button type="button" className="cs-icon" onClick={onClose} aria-label="Close chat">
              <X aria-hidden="true" />
            </button>
          )}
        </header>
        {call && (
          <p className="cs-oncall" role="status">
            <Phone aria-hidden="true" /> <b>{call.status}</b> <span>{call.mood}</span>
          </p>
        )}
        {remembering && <MemoryPanel sim={sim} id={id} />}
        <div className="cs-scroll cs-talk" aria-live="polite" hidden={remembering}>
          {!chats.length && (
            <p className="cs-quiet">
              Say hello. Small talk never changes the town. Ask {r.name} to do something, in
              English, Hindi or Hinglish, and they will walk there: “go to the café”, “ghar jao”, or
              “ask” someone a question.{' '}
              {ai.mode === 'rules' || ai.barred
                ? 'Answers here are put together from this resident’s own records by written rules, not by a language model.'
                : ai.mode === 'public' &&
                  'What you write is sent to a language model hosted on Cloudflare, with the last few lines of this chat and this resident’s record (or, if you send them to someone, your words and that person’s record), so leave out anything private. Built with Llama.'}
            </p>
          )}
          {lines.map(({ chat: c, task: t, card }, i) =>
            c ? (
              <p key={i} data-from={c.from}>
                {c.from === 'them' && c.source && <SourceTag source={c.source} />} {c.text}
              </p>
            ) : (
              <div
                key={t.id}
                className="cs-task"
                data-status={t.status}
                lang={t.lang === 'hi' ? 'hi' : undefined}
              >
                <p>
                  <b>{card.label}</b> <em>{card.status}</em>
                </p>
                {t.ask && (
                  <p>
                    {r.name}: “{t.ask}”
                  </p>
                )}
                {t.reply ? (
                  <p>
                    <SourceTag source={t.source!} /> {card.report}
                  </p>
                ) : (
                  // A refusal already said in the chat is not written out again here.
                  !chats.some((c) => c.from === 'them' && c.text.includes(card.note)) && (
                    <p>{card.note}</p>
                  )
                )}
                {t.outing && <p>{card.note}</p>}
                {isUnfinished(t) && (
                  <p>
                    <button type="button" className="cs-btn" onClick={() => onFollow(id)}>
                      <LocateFixed aria-hidden="true" /> Follow Task
                    </button>
                    {!t.meeting && t.status !== 'talking' && (
                      <button
                        type="button"
                        className="cs-btn"
                        disabled={!present}
                        onClick={() =>
                          sim.order(t.status === 'paused' ? { resume: t.id } : { pause: t.id })
                        }
                      >
                        {t.status === 'paused' ? 'Resume' : 'Pause'}
                      </button>
                    )}
                    <button
                      type="button"
                      className="cs-btn"
                      disabled={!present}
                      onClick={() => sim.order({ cancel: t.id })}
                    >
                      <X aria-hidden="true" /> Cancel Task
                    </button>
                  </p>
                )}
              </div>
            )
          )}
          {waiting && <p data-from="them">…</p>}
          <div ref={end} />
        </div>
        {!present && <p className="cs-quiet">Return to the latest moment to talk.</p>}
        {ai.mode === 'public' && ai.enabled && !remembering && <AgeAsk />}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!text.trim() || waiting || !present) return;
            void ai.talk(id, text);
            setText('');
            // The Send button greys out with the field empty, so the keyboard stays with the field.
            field.current?.focus({ preventScroll: true });
          }}
        >
          <input
            ref={field}
            value={text}
            maxLength={MAX_INPUT}
            onChange={(e) => setText(e.target.value)}
            aria-label={call ? `Say to ${r.name}` : `Message to ${r.name}`}
            placeholder={call ? `Say something to ${r.name}…` : `Message ${r.name}…`}
          />
          <button
            type="submit"
            className="cs-btn"
            disabled={!text.trim() || waiting || !present}
            aria-label="Send"
          >
            <Send aria-hidden="true" />
          </button>
        </form>
        {call && present && features.voiceCalling && (
          <VoiceControls sim={sim} id={id} busy={waiting} onHeard={(t) => void ai.talk(id, t)} />
        )}
        <PrivacyLink />
        {call && (
          <button type="button" className="cs-call cs-call--no" onClick={call.end}>
            <PhoneOff aria-hidden="true" /> End Call
          </button>
        )}
      </div>
    </Dialog>
  );
}
