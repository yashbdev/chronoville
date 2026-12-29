/** Everything the dashboard shows about the local model. */
import { Cpu, MessageCircle, Send, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { personById, type PersonId } from '../../data/people';
import { currentEmotion, MAX_INPUT } from '../ai/prompts';
import type { AiService } from '../ai/service';
import { clock, dayOf } from '../sim/calendar';
import { agentOf } from '../sim/engine';
import type { Simulation } from '../sim/simulation';
import Face from './Face';
import Dialog from '../../components/common/Dialog';
import { useAi, useSim } from './useSim';

export const SourceTag = ({ source }: { source: 'ai' | 'rules' }) => (
  <em className="cs-source" data-source={source}>
    {source === 'ai' ? 'AI' : 'Rule'}
  </em>
);

export function AiStatus({ ai }: { ai: AiService }) {
  useAi(ai);
  const state = ai.mode === 'rules' ? 'rules' : !ai.enabled ? 'off' : ai.status;
  const hosted = ai.mode === 'public';
  const label = {
    rules: 'Rule-based',
    off: 'Rules only',
    checking: 'Checking AI',
    ready: ai.thinking ? 'AI thinking' : hosted ? 'Public AI' : 'Local AI',
    'no-model': 'Model missing',
    offline: 'AI offline',
    spent: 'AI resting',
  }[state];
  const detail = {
    rules: 'Everyone here follows the city’s written rules. No language model is used.',
    off: 'AI is switched off in Settings. Rules decide.',
    checking: hosted ? 'Asking whether the model is free.' : 'Looking for Ollama on this computer.',
    ready: hosted
      ? 'A hosted model answers what you ask for. Daily choices follow the rules.'
      : ai.stats.lastMs
        ? `Ollama is connected. Last answer took ${(ai.stats.lastMs / 1000).toFixed(1)} s.`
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
      <button type="button" className="cs-btn cs-chat-open" onClick={() => onChat(id)}>
        <MessageCircle aria-hidden="true" /> Chat with Agent
      </button>
    </div>
  );
}

export function ChatDialog({
  sim,
  ai,
  id,
  onClose,
}: {
  sim: Simulation;
  ai: AiService;
  id: PersonId;
  onClose: () => void;
}) {
  useSim(sim);
  useAi(ai);
  const [text, setText] = useState('');
  const end = useRef<HTMLDivElement>(null);
  const r = personById(id);
  const chats = sim.chatsWith(id);
  const waiting = ai.replying.has(id);
  const present = sim.atPresent;
  // Braces matter: newer browsers return a promise here, which is not a cleanup.
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' });
  }, [chats.length, waiting]);
  return (
    <Dialog label={`Chat with ${r.name}`} className="cs-modal" onClose={onClose}>
      <div className="glass cs-sheet cs-chat">
        <header>
          <Face id={id} />
          <h2>{r.name}</h2>
          <AiStatus ai={ai} />
          <button type="button" className="cs-icon" onClick={onClose} aria-label="Close chat">
            <X aria-hidden="true" />
          </button>
        </header>
        <div className="cs-scroll cs-talk" aria-live="polite">
          {!chats.length && (
            <p className="cs-quiet">
              Say hello. Talking never changes the town.{' '}
              {ai.mode === 'rules'
                ? 'Answers here are put together from this resident’s own records by written rules, not by a language model.'
                : ai.mode === 'public' &&
                  'What you write is sent to a language model hosted on Cloudflare, with the last few lines of this chat and this resident’s record, so leave out anything private. Built with Llama.'}
            </p>
          )}
          {chats.map((c, i) => (
            <p key={i} data-from={c.from}>
              {c.from === 'them' && c.source && <SourceTag source={c.source} />} {c.text}
            </p>
          ))}
          {waiting && <p data-from="them">…</p>}
          <div ref={end} />
        </div>
        {!present && <p className="cs-quiet">Return to the latest moment to talk.</p>}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!text.trim() || waiting || !present) return;
            void ai.talk(id, text);
            setText('');
          }}
        >
          <input
            autoFocus
            value={text}
            maxLength={MAX_INPUT}
            onChange={(e) => setText(e.target.value)}
            aria-label={`Message to ${r.name}`}
            placeholder={`Message ${r.name}…`}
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
      </div>
    </Dialog>
  );
}
