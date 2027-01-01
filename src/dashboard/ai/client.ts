/**
 * Asks the model: the proxy on this computer, or the project's own Worker if the site was built with
 * one. Without either, nothing is ever requested.
 */
import { readAge } from './age';
import { ENDPOINT, MODE } from './mode';

export type Message = { role: 'system' | 'user' | 'assistant'; content: string };
/** spent: the hosted model has given all its free answers for today. */
export type Status = 'checking' | 'ready' | 'no-model' | 'offline' | 'spent';

/**
 * The last door before the hosted model: nothing at all goes to it from someone who has not said they
 * are 18 or older. The model on this computer is the visitor's own, and is not behind it.
 */
const shut = () => MODE === 'public' && readAge() !== 'adult';

export async function fetchStatus(): Promise<Status> {
  if (!ENDPOINT || shut()) return 'offline';
  try {
    const res = await fetch(`${ENDPOINT}/status`, { signal: AbortSignal.timeout(5000) });
    const data = (await res.json()) as {
      ollama?: boolean;
      available?: boolean;
      reason?: string;
    };
    if (data.available) return 'ready';
    if (MODE === 'public') return data.reason === 'quota' ? 'spent' : 'offline';
    return data.ollama ? 'no-model' : 'offline';
  } catch {
    return 'offline';
  }
}

/** The model on this computer is answering someone else, and will be free in a moment. */
export class BusyError extends Error {}

export async function complete(messages: Message[], format: object, cancel?: AbortSignal) {
  if (!ENDPOINT || shut()) throw new Error('there is no model here');
  const res = await fetch(`${ENDPOINT}/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages, format }),
    signal: cancel
      ? AbortSignal.any([cancel, AbortSignal.timeout(40_000)])
      : AbortSignal.timeout(40_000),
  });
  // Asking the hosted model again at once would only use up more of the visitor's share.
  if (res.status === 429 && MODE === 'local') throw new BusyError('busy');
  if (!res.ok) throw new Error(`the model answered ${res.status}`);
  const data = (await res.json()) as { content?: unknown; ms?: unknown; backup?: unknown };
  if (typeof data.content !== 'string') throw new Error('the answer holds no text');
  return { content: data.content, ms: Number(data.ms) || 0, backup: data.backup === true };
}
