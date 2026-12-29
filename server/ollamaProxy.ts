/**
 * The only door between the browser and Ollama. It runs inside Vite's dev and
 * preview servers, answers requests from this computer alone, and builds every
 * Ollama request itself: the page chooses the words, never the model or options.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';

const OLLAMA = 'http://127.0.0.1:11434';
export const MODEL = 'qwen3:4b-instruct-2507-q4_K_M';
const MAX_BODY = 24_000;
const TIMEOUT = 45_000;
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

type Message = { role: 'system' | 'user' | 'assistant'; content: string };

const reply = (res: ServerResponse, status: number, body: unknown) => {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
};

/** Refuses other machines, rebound host names and pages from other sites. */
function isLocal(req: IncomingMessage) {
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
    reply(res, 200, {
      ollama: true,
      model: MODEL,
      available: models.some((m) => m.name === MODEL),
    });
  } catch {
    reply(res, 200, { ollama: false, model: MODEL, available: false });
  }
}

/** One generation at a time, whichever tab asks: the machine has one model to share. */
let busy = false;

async function chat(req: IncomingMessage, res: ServerResponse) {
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
  // A browser that gives up, or a slow model, stops the generation.
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), TIMEOUT);
  res.on('close', () => !res.writableEnded && stop.abort());
  try {
    const answer = await fetch(`${OLLAMA}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: stop.signal,
      body: JSON.stringify({
        model: MODEL,
        messages: messages.map(({ role, content }) => ({ role, content })),
        format,
        stream: false,
        keep_alive: '10m',
        options: { temperature: 0.7, num_ctx: 4096, num_predict: 320 },
      }),
    });
    if (!answer.ok) return reply(res, 502, { error: `Ollama answered ${answer.status}` });
    const data = (await answer.json()) as {
      message?: { content?: string };
      total_duration?: number;
    };
    reply(res, 200, {
      content: data.message?.content ?? '',
      ms: Math.round((data.total_duration ?? 0) / 1e6),
    });
  } catch {
    if (!res.writableEnded) reply(res, 504, { error: 'Ollama did not answer in time' });
  } finally {
    clearTimeout(timer);
    busy = false;
  }
}

async function handle(req: IncomingMessage, res: ServerResponse) {
  if (!isLocal(req)) return reply(res, 403, { error: 'local requests only' });
  if (req.method === 'GET' && req.url === '/status') return status(res);
  if (req.method === 'POST' && req.url === '/chat') return chat(req, res);
  reply(res, 404, { error: 'not found' });
}

export function ollamaProxy(): Plugin {
  return {
    name: 'chronoville-ollama-proxy',
    configureServer: (server) => {
      server.middlewares.use('/api/ai', (req, res) => void handle(req, res));
    },
    configurePreviewServer: (server) => {
      server.middlewares.use('/api/ai', (req, res) => void handle(req, res));
    },
  };
}
