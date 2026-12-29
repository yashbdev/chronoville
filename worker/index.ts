/**
 * An optional, hosted answerer for a published CHRONOVILLE. NOT DEPLOYED: see worker/README.md.
 *
 * It speaks the same small language as the proxy to Ollama (`/status`, `/chat`), so the page works
 * alike with either. The page chooses the words. The model, the length of an answer and the number
 * of answers a day are fixed here, and every answer is checked again in the page before it is used.
 */
import { Quota, type Limits, type Verdict } from './quota.ts';

export { Quota };

type Stub = { fetch(request: Request): Promise<Response> };
export type Env = {
  AI: { run(model: string, input: object): Promise<unknown> };
  QUOTA: { idFromName(name: string): unknown; get(id: unknown): Stub };
  /** The published site, such as https://name.github.io. No other page may ask. */
  ALLOWED_ORIGIN: string;
  /** "on" to answer at all. Anything else switches the model off without a new site. */
  ENABLED: string;
  MODEL: string;
  DAILY_TOTAL: string;
  DAILY_EACH: string;
  PER_MINUTE: string;
};

/** Bytes. The page's largest questions are about half this; a token is never less than one byte. */
const MAX_BODY = 8_000;
const MAX_MESSAGES = 10;
const MAX_TEXT = 6_000;
const MAX_FORMAT = 4_000;
const MAX_ANSWER = 4_000;
const TIMEOUT = 25_000;

type Message = { role: string; content: string };

const isMessage = (m: unknown): m is Message => {
  const { role, content } = (m ?? {}) as Partial<Message>;
  return (
    ['system', 'user', 'assistant'].includes(role as string) &&
    typeof content === 'string' &&
    content.length > 0 &&
    content.length <= MAX_TEXT
  );
};

/** What the page asks, or null if it is anything but one of the page's own questions. */
export function readQuestion(text: string) {
  let body: { messages?: unknown; format?: unknown };
  try {
    body = JSON.parse(text);
  } catch {
    return null;
  }
  const { messages, format } = body ?? {};
  if (!Array.isArray(messages) || messages.length < 2 || messages.length > MAX_MESSAGES)
    return null;
  if (!messages.every(isMessage)) return null;
  // One instruction, first, and the visitor's words last.
  if (messages.findLastIndex((m) => m.role === 'system') !== 0) return null;
  if (messages[messages.length - 1].role !== 'user') return null;
  if (!format || typeof format !== 'object' || Array.isArray(format)) return null;
  if ((format as { type?: unknown }).type !== 'object') return null;
  if (JSON.stringify(format).length > MAX_FORMAT) return null;
  return { messages: messages.map(({ role, content }) => ({ role, content })), format };
}

/** The model's answer as text holding one JSON object, or null. */
export function readAnswer(result: unknown) {
  const { response } = (result ?? {}) as { response?: unknown };
  const text = typeof response === 'string' ? response : JSON.stringify(response ?? null);
  if (text.length > MAX_ANSWER) return null;
  try {
    const value: unknown = JSON.parse(text);
    return value && typeof value === 'object' && !Array.isArray(value) ? text : null;
  } catch {
    return null;
  }
}

/** Never more than was meant, even if a setting is missing or misspelt. */
const limit = (value: string, most: number) => {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) && n >= 0 ? Math.min(n, most) : 0;
};
const limitsOf = (env: Env): Limits => ({
  total: limit(env.DAILY_TOTAL, 500),
  each: limit(env.DAILY_EACH, 100),
  perMinute: limit(env.PER_MINUTE, 20),
});

async function count(env: Env, request: Request, what: 'look' | 'take' | 'spent') {
  const address = request.headers.get('CF-Connecting-IP') ?? 'unknown';
  const answer = await env.QUOTA.get(env.QUOTA.idFromName('all')).fetch(
    new Request('https://quota/', {
      method: 'POST',
      body: JSON.stringify({ do: what, address, limits: limitsOf(env) }),
    })
  );
  return ((await answer.json()) as { verdict: Verdict }).verdict;
}

const inTime = <T>(work: Promise<T>) => {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout')), TIMEOUT);
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
};

/** Cloudflare's own word that the free allowance of the day is used up. */
const isSpent = (error: unknown) => /\b3036\b|daily free allocation/i.test(String(error));

async function chat(request: Request, env: Env): Promise<[number, object]> {
  if (!/^application\/json\b/.test(request.headers.get('Content-Type') ?? ''))
    return [415, { error: 'send JSON' }];
  if (Number(request.headers.get('Content-Length') ?? 0) > MAX_BODY)
    return [413, { error: 'too long' }];
  const text = await request.text();
  if (new TextEncoder().encode(text).length > MAX_BODY) return [413, { error: 'too long' }];
  const question = readQuestion(text);
  if (!question) return [400, { error: 'bad request' }];

  const verdict = await count(env, request, 'take');
  if (verdict === 'slow') return [429, { error: 'too many questions in a minute' }];
  if (verdict !== 'ok') return [503, { error: 'quota' }];

  const started = Date.now();
  try {
    const result = await inTime(
      env.AI.run(env.MODEL, {
        messages: question.messages,
        response_format: { type: 'json_schema', json_schema: question.format },
        max_tokens: 320,
        temperature: 0.7,
        stream: false,
      })
    );
    const content = readAnswer(result);
    return content
      ? [200, { content, ms: Date.now() - started }]
      : [502, { error: 'the model gave no usable answer' }];
  } catch (error) {
    if (isSpent(error)) {
      await count(env, request, 'spent');
      return [503, { error: 'quota' }];
    }
    // The reason stays here: it could name internals, and the page only needs to know that it failed.
    return [504, { error: 'the model did not answer' }];
  }
}

async function answer(request: Request, env: Env): Promise<[number, object]> {
  const { pathname } = new URL(request.url);
  const on = env.ENABLED === 'on';
  if (request.method === 'GET' && pathname === '/status') {
    if (!on) return [200, { available: false, reason: 'off' }];
    const available = (await count(env, request, 'look')) === 'ok';
    return [200, available ? { available } : { available, reason: 'quota' }];
  }
  if (request.method === 'POST' && pathname === '/chat')
    return on ? chat(request, env) : [503, { error: 'off' }];
  return [404, { error: 'not found' }];
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = request.headers.get('Origin');
    const headers: Record<string, string> = { 'Cache-Control': 'no-store', Vary: 'Origin' };
    // Keeps other sites from using it. A script can pretend, which is what the daily limits are for.
    if (!env.ALLOWED_ORIGIN || origin !== env.ALLOWED_ORIGIN)
      return Response.json({ error: 'not from here' }, { status: 403, headers });
    headers['Access-Control-Allow-Origin'] = origin;
    if (request.method === 'OPTIONS') {
      headers['Access-Control-Allow-Methods'] = 'GET, POST';
      headers['Access-Control-Allow-Headers'] = 'Content-Type';
      headers['Access-Control-Max-Age'] = '86400';
      return new Response(null, { status: 204, headers });
    }
    try {
      const [status, body] = await answer(request, env);
      return Response.json(body, { status, headers });
    } catch {
      return Response.json({ error: 'failed' }, { status: 500, headers });
    }
  },
};
