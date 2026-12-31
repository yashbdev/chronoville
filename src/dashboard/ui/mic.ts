/**
 * The microphone: opening it, hearing where a sentence begins and ends, and packing the sound for
 * the speech model on this computer. Nothing here keeps or saves what is heard.
 */
export const RATE = 16_000;
/** Samples in one frame: 64 ms. */
export const FRAME = 1024;

const CALIBRATE = 6;
const PRE_ROLL = 6;
/** A pause this long ends a sentence: about 1.2 seconds. */
const PAUSE = 19;
const SHORTEST = 4;
const LONGEST = Math.round((25 * RATE) / FRAME);
const PARTIAL = 22;
const FLOOR = 0.003;
const QUIETEST = 0.01;

export const loudness = (frame: Float32Array) => {
  let sum = 0;
  for (const v of frame) sum += v * v;
  return Math.sqrt(sum / frame.length);
};

export type Segment = { type: 'start' | 'partial' | 'end' | 'noise'; audio?: Float32Array };

const join = (frames: Float32Array[]) => {
  const all = new Float32Array(frames.reduce((n, f) => n + f.length, 0));
  let at = 0;
  for (const f of frames) {
    all.set(f, at);
    at += f.length;
  }
  return all;
};

/** Cuts a stream of frames into sentences, by how loud they are against the room. */
export function segmenter() {
  let floor = FLOOR;
  let seen = 0;
  let quietest = Infinity;
  let before: Float32Array[] = [];
  let said: Float32Array[] | null = null;
  let loud = 0;
  let quiet = 0;
  let voiced = 0;
  const reset = () => {
    said = null;
    before = [];
    loud = quiet = voiced = 0;
  };
  return {
    reset,
    push(frame: Float32Array): Segment | null {
      const level = loudness(frame);
      // The first moments tell how noisy the room is.
      if (seen < CALIBRATE) {
        seen += 1;
        quietest = Math.min(quietest, level);
        // Capped, so that someone already speaking does not set the bar above their own voice.
        if (seen === CALIBRATE) floor = Math.min(0.015, Math.max(FLOOR, quietest));
        else {
          before.push(frame);
          return null;
        }
      }
      const bar = Math.max(QUIETEST, floor * 3);
      if (!said) {
        if (level < bar) floor += (Math.max(FLOOR, level) - floor) * 0.03;
        before.push(frame);
        if (before.length > PRE_ROLL) before.shift();
        loud = level >= bar ? loud + 1 : 0;
        if (loud < 2) return null;
        said = before;
        before = [];
        voiced = loud;
        quiet = 0;
        return { type: 'start' };
      }
      said.push(frame);
      if (level >= bar * 0.7) {
        voiced += 1;
        quiet = 0;
      } else quiet += 1;
      if (quiet >= PAUSE || said.length >= LONGEST) {
        const audio = join(said);
        const real = voiced >= SHORTEST;
        reset();
        return real ? { type: 'end', audio } : { type: 'noise' };
      }
      return said.length % PARTIAL === 0 && voiced >= SHORTEST && quiet === 0
        ? { type: 'partial', audio: join(said) }
        : null;
    },
  };
}

const wordsIn = (text: string) => text.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];

/** Whether what was heard is only the resident's own line coming back through the speakers. */
export function echoes(heard: string, spoken: string) {
  const words = wordsIn(heard);
  if (words.length < 3) return false;
  const said = new Set(wordsIn(spoken));
  return words.filter((w) => said.has(w)).length / words.length >= 0.8;
}

export const sameWords = (a: string, b: string) => wordsIn(a).join(' ') === wordsIn(b).join(' ');

/** 16-bit mono WAV, which is what the speech model reads. */
export function toWav(audio: Float32Array) {
  const out = new DataView(new ArrayBuffer(44 + audio.length * 2));
  const word = (at: number, s: string) => {
    for (let i = 0; i < s.length; i++) out.setUint8(at + i, s.charCodeAt(i));
  };
  word(0, 'RIFF');
  out.setUint32(4, 36 + audio.length * 2, true);
  word(8, 'WAVE');
  word(12, 'fmt ');
  out.setUint32(16, 16, true);
  out.setUint16(20, 1, true);
  out.setUint16(22, 1, true);
  out.setUint32(24, RATE, true);
  out.setUint32(28, RATE * 2, true);
  out.setUint16(32, 2, true);
  out.setUint16(34, 16, true);
  word(36, 'data');
  out.setUint32(40, audio.length * 2, true);
  audio.forEach((v, i) => out.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 0x7fff, true));
  return out.buffer;
}

/** What to tell the visitor when the microphone cannot be opened. */
export function micError(name: string) {
  if (name === 'NotAllowedError' || name === 'SecurityError')
    return 'The microphone is blocked. In Chrome, click the icon left of the address, set Microphone to Allow, and reload. On a Mac, also turn on Google Chrome in System Settings → Privacy & Security → Microphone.';
  if (name === 'NotFoundError' || name === 'OverconstrainedError')
    return 'No microphone was found. Plug one in or choose another, then try again.';
  if (name === 'NotReadableError' || name === 'AbortError')
    return 'The microphone could not be started. Another app may be holding it, or macOS is not letting Chrome use it.';
  return `The microphone could not be opened (${name || 'unknown reason'}). You can still type.`;
}

/** Collects the microphone's samples into frames, off the page's own thread. */
const TAP = `registerProcessor('tap', class extends AudioWorkletProcessor {
  constructor() { super(); this.frame = new Float32Array(${FRAME}); this.at = 0; }
  process(inputs) {
    const sound = inputs[0][0];
    if (!sound) return true;
    for (const v of sound) {
      this.frame[this.at++] = v;
      if (this.at === ${FRAME}) { this.port.postMessage(this.frame.slice()); this.at = 0; }
    }
    return true;
  }
});`;

export type Mic = { label: string; stop: () => void };

/** Opens the microphone. The browser asks the visitor first. Throws with the browser's error name. */
export async function openMic(
  device: string,
  frame: (samples: Float32Array) => void,
  lost: () => void
): Promise<Mic> {
  if (!navigator.mediaDevices?.getUserMedia)
    throw new DOMException('no capture', 'NotSupportedError');
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
      ...(device && { deviceId: { exact: device } }),
    },
  });
  const track = stream.getAudioTracks()[0];
  let context: AudioContext | null = null;
  const stop = () => {
    stream.getTracks().forEach((t) => t.stop());
    void context?.close().catch(() => {});
    context = null;
  };
  try {
    context = new AudioContext({ sampleRate: RATE });
    const url = URL.createObjectURL(new Blob([TAP], { type: 'text/javascript' }));
    await context.audioWorklet.addModule(url).finally(() => URL.revokeObjectURL(url));
    const tap = new AudioWorkletNode(context, 'tap');
    tap.port.onmessage = (e) => frame(e.data as Float32Array);
    context.createMediaStreamSource(stream).connect(tap);
    // It passes no sound on; being connected is what keeps it running.
    tap.connect(context.destination);
    await context.resume();
  } catch (e) {
    stop();
    throw e;
  }
  track.onended = lost;
  return { label: track.label, stop };
}

export type Device = { id: string; label: string };

export async function microphones(): Promise<Device[]> {
  const all = (await navigator.mediaDevices?.enumerateDevices()) ?? [];
  return all
    .filter((d) => d.kind === 'audioinput' && d.deviceId)
    .map((d, i) => ({ id: d.deviceId, label: d.label || `Microphone ${i + 1}` }));
}

const isThisComputer = (host: string) => /^(localhost|127\.0\.0\.1|\[::1\])$/.test(host);

/* --------------------------- The model on this computer -------------------- */

/** The model's name where this server can turn speech into text; null where it cannot. */
export async function localModel(warm = false): Promise<string | null> {
  // A published site has no speech server, and does not go looking for one.
  if (!isThisComputer(location.hostname)) return null;
  try {
    const answer = await fetch(warm ? '/api/speech?warm=1' : '/api/speech', {
      signal: AbortSignal.timeout(3000),
    });
    const body = (await answer.json()) as { available?: boolean; model?: string };
    return body.available ? (body.model ?? 'whisper') : null;
  } catch {
    return null;
  }
}

export async function transcribe(audio: Float32Array, lang: 'en' | 'hi', signal: AbortSignal) {
  const answer = await fetch(`/api/speech?lang=${lang}`, {
    method: 'POST',
    headers: { 'Content-Type': 'audio/wav' },
    body: toWav(audio),
    signal,
  });
  if (!answer.ok) throw new Error(`speech server answered ${answer.status}`);
  return ((await answer.json()) as { text: string }).text;
}
