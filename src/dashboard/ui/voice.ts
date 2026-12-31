/**
 * Speaking and listening on a call, with nothing sent anywhere. Replies are read only by voices that
 * are on this computer, and the microphone is only used where the browser can turn speech into text
 * on the device itself. Where it cannot, there is no voice typing: it never falls back to a server.
 */
import type { Lang } from '../sim/actions';

/* -------------------------------- Speaking -------------------------------- */

/** Voice names shipped with common systems, to give women and men a voice that suits them. */
const WOMEN =
  /\b(samantha|victoria|karen|moira|tessa|veena|lekha|kiyara|sangeeta|isha|ava|allison|susan|zoe|zira|heera|female)\b/i;
const MEN =
  /\b(daniel|alex|fred|rishi|aman|neel|oliver|thomas|tom|aaron|arthur|david|mark|ravi|hemant|male)\b/i;

/** Hinglish is written in English letters, so an Indian English voice reads it. */
const TAGS: Record<Lang, string[]> = {
  en: ['en-IN', 'en-GB', 'en-US', 'en'],
  hinglish: ['en-IN', 'hi-IN', 'en'],
  hi: ['hi-IN', 'hi'],
};

export type VoiceLike = { name: string; lang: string; localService: boolean };

/** The best voice on this computer for a language; null where there is none. */
export function pickVoice<V extends VoiceLike>(voices: V[], lang: Lang, woman: boolean): V | null {
  // A voice that is not local would send the words away to be read.
  const local = voices.filter((v) => v.localService);
  const spoken = TAGS[lang].map((tag) =>
    local.filter((v) => v.lang.replace('_', '-').startsWith(tag))
  );
  const own = woman ? WOMEN : MEN;
  const other = woman ? MEN : WOMEN;
  // A voice of their own sex in any suitable accent comes before the nearest accent.
  for (const fits of [(v: V) => own.test(v.name), (v: V) => !other.test(v.name), () => true])
    for (const speak of spoken) {
      const found = speak.find(fits);
      if (found) return found;
    }
  return null;
}

export const canSpeak = () => typeof speechSynthesis !== 'undefined';

/** Reads a line aloud. False where no voice on this computer can. */
export function speak(
  text: string,
  lang: Lang,
  woman: boolean,
  on: { start: () => void; end: () => void }
) {
  if (!canSpeak()) return false;
  const voice = pickVoice(speechSynthesis.getVoices(), lang, woman);
  if (!voice) return false;
  speechSynthesis.cancel();
  const line = new SpeechSynthesisUtterance(text);
  line.voice = voice;
  line.lang = voice.lang;
  // Where the system offers no voice of their own sex, the pitch at least leans that way.
  line.pitch = (woman ? MEN : WOMEN).test(voice.name) ? (woman ? 1.3 : 0.8) : 1;
  line.onstart = on.start;
  line.onend = on.end;
  line.onerror = on.end;
  speechSynthesis.speak(line);
  return true;
}

export const hush = () => canSpeak() && speechSynthesis.cancel();

/* -------------------------------- Listening ------------------------------- */

type Options = { langs: string[]; processLocally: true };
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  processLocally: boolean;
  onresult: (e: {
    resultIndex: number;
    results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
  }) => void;
  onerror: (e: { error: string }) => void;
  onend: () => void;
  start: () => void;
  abort: () => void;
};
type Engine = {
  new (): Recognition;
  available?: (o: Options) => Promise<string>;
  install?: (o: Options) => Promise<boolean>;
};

const engine = (): Engine | undefined => {
  const w = globalThis as unknown as {
    SpeechRecognition?: Engine;
    webkitSpeechRecognition?: Engine;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};

export type Ears = 'ready' | 'needs-pack' | 'none';

/** Whether speech can be turned into text here without leaving the computer. */
export async function hearing(tag: string): Promise<Ears> {
  const E = engine();
  // Without this question there is no knowing where the sound would go.
  if (!E?.available) return 'none';
  try {
    const status = await E.available({ langs: [tag], processLocally: true });
    return status === 'available' ? 'ready' : status === 'unavailable' ? 'none' : 'needs-pack';
  } catch {
    return 'none';
  }
}

/** Fetches the browser's language pack. A download, so only ever run from the visitor's click. */
export async function fetchPack(tag: string) {
  try {
    return (await engine()?.install?.({ langs: [tag], processLocally: true })) ?? false;
  } catch {
    return false;
  }
}

/** Listens until stopped, handing over each finished sentence. The browser asks for the microphone. */
export function listen(
  tag: string,
  heard: (text: string) => void,
  failed: (why: string) => void,
  /** What has been made out so far, while the sentence is still being said. */
  partly: (text: string) => void = () => {}
) {
  const E = engine()!;
  const r = new E();
  let on = true;
  r.lang = tag;
  r.continuous = true;
  r.interimResults = true;
  r.processLocally = true;
  r.onresult = (e) => {
    let unfinished = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const said = e.results[i][0].transcript.trim();
      if (!on || !said) continue;
      if (e.results[i].isFinal) heard(said);
      else unfinished = `${unfinished} ${said}`.trim();
    }
    if (on) partly(unfinished);
  };
  r.onerror = (e) => {
    // Silence is not a fault: listening goes on.
    if (e.error === 'no-speech' || e.error === 'aborted') return;
    on = false;
    failed(
      e.error === 'not-allowed'
        ? 'The microphone was not allowed. You can still type.'
        : e.error === 'audio-capture'
          ? 'No microphone was found. You can still type.'
          : 'Voice typing stopped working. You can still type.'
    );
  };
  r.onend = () => {
    if (on) r.start();
  };
  r.start();
  return () => {
    on = false;
    r.abort();
  };
}
