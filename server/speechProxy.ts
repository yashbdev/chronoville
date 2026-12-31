/**
 * Speech to text on this computer. It runs inside Vite's dev and preview servers, answers requests
 * from this computer alone, and hands the sound to whisper.cpp on the same machine. The sound is
 * held in memory only: nothing is written to disk and nothing goes anywhere else.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createServer as createSocket, type AddressInfo } from 'node:net';
import { homedir } from 'node:os';
import path from 'node:path';
import type { Plugin } from 'vite';
import { isLocal } from './ollamaProxy.ts';

/** Thirty seconds of 16 kHz mono sound, with room to spare. */
const MAX_AUDIO = 1_200_000;
const IDLE = 10 * 60_000;
/** A model that failed is left alone for this long, and the next one does the work. */
const REST = 5 * 60_000;
const MODELS = path.join(homedir(), '.local/share/whisper.cpp/models');
/** Said by the model of near silence, and worth nothing unless it is sure. */
const IMAGINED = /^[\s.!,]*(you|thank you|thanks for watching|bye|okay|so)?[\s.!,]*$/i;

const find = (named: string | undefined, choices: string[]) =>
  named !== undefined ? (existsSync(named) ? named : undefined) : choices.find(existsSync);
const program = () =>
  find(process.env.WHISPER_SERVER, [
    '/opt/homebrew/bin/whisper-server',
    '/usr/local/bin/whisper-server',
  ]);
/** The models already on this computer, the better one first. None is ever fetched from here. */
const models = () =>
  (
    process.env.WHISPER_MODEL?.split(path.delimiter) ??
    ['ggml-small.bin', 'ggml-base.bin'].map((f) => path.join(MODELS, f))
  ).filter((file) => existsSync(file));
const nameOf = (file: string) => path.basename(file, '.bin').replace('ggml-', '');

const reply = (res: ServerResponse, status: number, body: unknown) => {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
};

function read(req: IncomingMessage) {
  return new Promise<Buffer>((resolve, reject) => {
    const parts: Buffer[] = [];
    let size = 0;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size <= MAX_AUDIO) return void parts.push(chunk);
      req.removeAllListeners('data');
      req.resume();
      reject(new Error('too large'));
    });
    req.on('end', () => resolve(Buffer.concat(parts)));
    req.on('error', reject);
  });
}

type Heard = {
  text?: string;
  segments?: Array<{ words?: Array<{ probability: number }> }>;
};

/**
 * How much of its half-minute window the model has to work through, in steps of 20 ms. Sized to the
 * sentence with room to spare: the same words come out two to three times sooner.
 */
export const windowFor = (wav: Buffer) =>
  Math.min(1500, Math.max(512, Math.ceil((wav.length - 44) / 32_000) * 50 + 160));

/** The words, or nothing where the model was only guessing at silence. */
export function wordsHeard({ text = '', segments = [] }: Heard) {
  const clean = text
    .replace(/\[[^\]]*\]|\([^)]*\)|[♪*]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const chances = segments.flatMap((s) => s.words ?? []).map((w) => w.probability);
  const sure = chances.length ? chances.reduce((a, b) => a + b, 0) / chances.length : 1;
  return IMAGINED.test(clean) && sure < 0.75 ? '' : clean;
}

const freePort = () =>
  new Promise<number>((resolve) => {
    const s = createSocket().listen(0, '127.0.0.1', () => {
      const { port } = s.address() as AddressInfo;
      s.close(() => resolve(port));
    });
  });

/** One whisper.cpp server, started when first wanted and put away when left alone. */
function whisper() {
  let child: ChildProcess | null = null;
  let address: Promise<string> | null = null;
  let loaded = '';
  let idle: ReturnType<typeof setTimeout> | undefined;
  const failed = new Map<string, number>();
  const usable = () => models().filter((m) => (failed.get(m) ?? 0) <= Date.now());
  /** The best model that has not just failed; if all have, the plainest is tried again. */
  const choice = () => usable()[0] ?? models().at(-1);
  const stop = () => {
    clearTimeout(idle);
    child?.kill();
    child = null;
    address = null;
  };
  const start = async (file: string) => {
    const port = await freePort();
    const started = spawn(
      program()!,
      ['-m', file, '--host', '127.0.0.1', '--port', String(port), '-sns', '-nt'],
      { stdio: 'ignore' }
    );
    child = started;
    let gone = false;
    const lost = () => {
      gone = true;
      if (child === started) stop();
    };
    started.once('exit', lost).once('error', lost);
    const url = `http://127.0.0.1:${port}`;
    for (let i = 0; i < 100 && !gone; i++) {
      try {
        await fetch(url, { signal: AbortSignal.timeout(500) });
        return url;
      } catch {
        await new Promise((r) => setTimeout(r, 150));
      }
    }
    stop();
    throw new Error('whisper did not start');
  };
  const ready = (file: string) => {
    if (file !== loaded) stop();
    loaded = file;
    clearTimeout(idle);
    idle = setTimeout(stop, IDLE);
    idle.unref?.();
    return (address ??= start(file));
  };
  const ask = async (file: string, audio: Buffer, lang: 'en' | 'hi') => {
    const url = await ready(file);
    const form = new FormData();
    form.set('file', new Blob([new Uint8Array(audio)], { type: 'audio/wav' }), 'said.wav');
    form.set('language', lang);
    form.set('response_format', 'verbose_json');
    form.set('temperature', '0');
    // The basic model loses words when hurried like this, and is quick enough without.
    if (nameOf(file) !== 'base') form.set('audio_ctx', String(windowFor(audio)));
    // Without this Hindi is liable to come out in Urdu script.
    if (lang === 'hi') form.set('prompt', 'नमस्ते, आप कैसे हैं?');
    const answer = await fetch(`${url}/inference`, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(15_000),
    });
    if (!answer.ok) throw new Error(`whisper answered ${answer.status}`);
    return wordsHeard((await answer.json()) as Heard);
  };
  return {
    stop,
    choice,
    /** Loads the model ahead of the first sentence. */
    warm() {
      const file = choice();
      if (file) ready(file).catch(() => {});
    },
    async hear(audio: Buffer, lang: 'en' | 'hi') {
      for (;;) {
        const file = choice()!;
        try {
          return { text: await ask(file, audio, lang), model: nameOf(file) };
        } catch (e) {
          failed.set(file, Date.now() + REST);
          stop();
          if (!usable().length) throw e;
        }
      }
    },
  };
}

export function speechProxy(): Plugin {
  const ears = whisper();
  const serve = (
    middlewares: {
      use: (
        path: string,
        fn: (req: IncomingMessage, res: ServerResponse) => void | Promise<void>
      ) => void;
    },
    server: { once: (e: 'close', fn: () => void) => void } | null
  ) => {
    server?.once('close', ears.stop);
    process.once('exit', ears.stop);
    middlewares.use('/api/speech', async (req, res) => {
      if (!isLocal(req)) return reply(res, 403, { error: 'local only' });
      const file = ears.choice();
      const ready = !!program() && !!file;
      if (req.method === 'GET') {
        if (ready && req.url?.includes('warm')) ears.warm();
        return reply(res, 200, { available: ready, model: ready ? nameOf(file) : null });
      }
      // A page from elsewhere cannot send this type without being asked first, and is refused.
      if (req.method !== 'POST' || req.headers['content-type'] !== 'audio/wav')
        return reply(res, 405, { error: 'send audio/wav' });
      if (!ready) return reply(res, 503, { error: 'whisper is not installed' });
      const lang = new URL(req.url ?? '', 'http://x').searchParams.get('lang');
      try {
        const audio = await read(req);
        if (audio.toString('latin1', 0, 4) !== 'RIFF')
          return reply(res, 400, { error: 'not a wav' });
        reply(res, 200, await ears.hear(audio, lang === 'hi' ? 'hi' : 'en'));
      } catch (e) {
        const large = (e as Error).message === 'too large';
        reply(res, large ? 413 : 502, { error: large ? 'too long' : 'could not transcribe' });
      }
    });
  };
  return {
    name: 'chronoville-speech',
    configureServer: (s) => serve(s.middlewares, s.httpServer),
    configurePreviewServer: (s) => serve(s.middlewares, s.httpServer),
  };
}
