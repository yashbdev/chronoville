/**
 * The only door between the browser and Ollama. It runs inside Vite's dev and
 * preview servers, answers requests from this computer alone, and builds every
 * Ollama request itself: the page chooses the words, never the model or options.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';

const OLLAMA = 'http://127.0.0.1:11434';
export const MODEL = 'qwen3:4b-instruct-2507-q4_K_M';
/** Asked only when the first cannot answer. It is on this computer too. */
export const BACKUP = 'gemma3:4b';
const MAX_BODY = 24_000;
/** The first model's share of the wait, and the whole of it. The page gives up at 40 seconds. */
const TIMES = { first: 22_000, total: 38_000 };
/** After two failures running, the first model is left alone for this long. */
const REST = 5 * 60_000;
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

type Message = { role: 'system' | 'user' | 'assistant'; content: string };

const reply = (res: ServerResponse, status: number, body: unknown) => {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
};

/** Refuses other machines, rebound host names and pages from other sites. */
export function isLocal(req: IncomingMessage) {
  const from = req.socket.remoteAddress ?? '';
  const host = req.headers.host ?? '';
  const origin = req.headers.origin;
  return (
    (from === '::1' || from.startsWith('127.') || from.startsWith('::ffff:127.')) &&
    LOCAL.test(host) &&
    (!origin || origin === `http://${host}`)
  );
}

function read(req: IncomingMessage) {
  return new Promise<string>((resolve, reject) => {
    let text = '';
    req.setEncoding('utf8');
    req.on('data', (chunk: string) => {
      text += chunk;
      if (text.length <= MAX_BODY) return;
      // The rest is let through unread.
      req.removeAllListeners('data');
      req.resume();
      reject(new Error('too large'));
    });
    req.on('end', () => resolve(text));
    req.on('error', reject);
  });
}

const isMessage = (m: unknown): m is Message =>
  !!m &&
  typeof m === 'object' &&
  ['system', 'user', 'assistant'].includes((m as Message).role) &&
  typeof (m as Message).content === 'string';

async function status(res: ServerResponse) {
  try {
    const answer = await fetch(`${OLLAMA}/api/tags`, { signal: AbortSignal.timeout(3000) });
    const { models = [] } = (await answer.json()) as { models?: Array<{ name: string }> };
    const has = (name: string) => models.some((m) => m.name === name);
    reply(res, 200, {
      ollama: true,
      model: has(MODEL) || !has(BACKUP) ? MODEL : BACKUP,
      available: has(MODEL) || has(BACKUP),
    });
  } catch {
    reply(res, 200, { ollama: false, model: MODEL, available: false });
  }
}

const post = (path: string, body: object, signal: AbortSignal) =>
  fetch(`${OLLAMA}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify(body),
  });

/** One answer from one model: a JSON object in text, or an error. */
async function generate(model: string, messages: Message[], format: object, signal: AbortSignal) {
  const answer = await post(
    '/api/chat',
    {
      model,
      messages,
      format,
      stream: false,
      keep_alive: '10m',
      // Small batches leave the graphics chip, which also draws the city, gaps to draw in.
      options: { temperature: 0.7, num_ctx: 4096, num_predict: 320, num_batch: 32 },
    },
    signal
  );
  if (!answer.ok) throw new Error(`Ollama answered ${answer.status}`);
  const data = (await answer.json()) as {
    message?: { content?: string };
    total_duration?: number;
  };
  const content = data.message?.content ?? '';
  const value: unknown = JSON.parse(content);
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('not an object');
  return { content, ms: Math.round((data.total_duration ?? 0) / 1e6) };
}

/** What one server remembers between questions. */
function asker(times: typeof TIMES) {
  /** One generation at a time, whichever tab asks: the machine has one model to share. */
  let busy = false;
  let resident: string | null = null;
  let failures = 0;
  let restUntil = 0;

  return async function chat(req: IncomingMessage, res: ServerResponse) {
    if (!/^application\/json/.test(req.headers['content-type'] ?? ''))
      return reply(res, 415, { error: 'send JSON' });
    let body: { messages?: unknown; format?: unknown };
    try {
      body = JSON.parse(await read(req));
    } catch {
      return reply(res, 400, { error: 'bad request' });
    }
    const { messages, format } = body;
    if (!Array.isArray(messages) || messages.length > 16 || !messages.every(isMessage))
      return reply(res, 400, { error: 'bad messages' });
    if (!format || typeof format !== 'object') return reply(res, 400, { error: 'schema needed' });
    if (busy) return reply(res, 429, { error: 'the model is busy' });
    busy = true;
    // A browser that gives up stops the generation, and nothing else is tried for it.
    const gone = new AbortController();
    res.on('close', () => !res.writableEnded && gone.abort());
    const asked = messages.map(({ role, content }) => ({ role, content }));
    const began = Date.now();
    const order = began < restUntil ? [BACKUP, MODEL] : [MODEL, BACKUP];
    try {
      for (const [i, model] of order.entries()) {
        const left = times.total - (Date.now() - began);
        if (gone.signal.aborted || left <= 0) break;
        const wait = AbortSignal.any([
          gone.signal,
          AbortSignal.timeout(i ? left : Math.min(times.first, left)),
        ]);
        try {
          // Only one of them is held in memory at a time.
          if (resident && resident !== model)
            await post('/api/generate', { model: resident, keep_alive: 0 }, wait);
          resident = model;
          const answer = await generate(model, asked, format, wait);
          if (model === MODEL) failures = 0;
          return reply(res, 200, { ...answer, ...(model === BACKUP && { backup: true }) });
        } catch (error) {
          if (gone.signal.aborted) break;
          // No Ollama at all: another model would not be reached either.
          if (error instanceof TypeError) break;
          if (model === MODEL && ++failures >= 2) restUntil = Date.now() + REST;
        }
      }
      if (!res.writableEnded) reply(res, 504, { error: 'Ollama did not answer' });
    } finally {
      busy = false;
    }
  };
}

async function handle(chat: ReturnType<typeof asker>, req: IncomingMessage, res: ServerResponse) {
  if (!isLocal(req)) return reply(res, 403, { error: 'local requests only' });
  if (req.method === 'GET' && req.url === '/status') return status(res);
  if (req.method === 'POST' && req.url === '/chat') return chat(req, res);
  reply(res, 404, { error: 'not found' });
}

export function ollamaProxy(times = TIMES): Plugin {
  const chat = asker(times);
  const serve = (req: IncomingMessage, res: ServerResponse) => void handle(chat, req, res);
  return {
    name: 'chronoville-ollama-proxy',
    configureServer: (server) => {
      server.middlewares.use('/api/ai', serve);
    },
    configurePreviewServer: (server) => {
      server.middlewares.use('/api/ai', serve);
    },
  };
}
