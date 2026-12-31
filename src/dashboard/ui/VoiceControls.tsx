/**
 * Voice on a call: speak, and it is written, sent and answered aloud; then it listens again. Speech
 * is turned into text by the model on this computer, or else by a browser that can do so on the
 * device. The microphone is opened only by the visitor, and shut the moment the call ends.
 */
import { Mic, MicOff, Volume2, VolumeX } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { PersonId } from '../../data/people';
import { isWoman } from '../../data/profiles';
import { langOf, saysNoLanguage } from '../ai/command';
import type { Lang } from '../sim/actions';
import type { Simulation } from '../sim/simulation';
import {
  echoes,
  localModel,
  loudness,
  micError,
  microphones,
  openMic,
  sameWords,
  segmenter,
  transcribe,
} from './mic';
import type { Device, Mic as OpenMic } from './mic';
import { romanize } from './romanize';
import { canSpeak, fetchPack, hearing, hush, listen, speak } from './voice';

const REPLIES = 'chronoville:spoken-replies';
const wanted = () => {
  try {
    return localStorage.getItem(REPLIES) === 'on';
  } catch {
    return false;
  }
};
const remember = (on: boolean) => {
  try {
    localStorage.setItem(REPLIES, on ? 'on' : 'off');
  } catch {
    // Not remembered, then: it still holds for this call.
  }
};

/** Who turns speech into text here. */
type Ears =
  | { by: 'checking' | 'needs-pack' | 'nothing' }
  | { by: 'model'; model: string }
  | { by: 'browser' };

const tagOf = (lang: Lang) => (lang === 'hi' ? 'hi-IN' : 'en-IN');
/** Left shut this long after a reply, so that the end of it is not heard. */
const TAIL = 500;
const BARS = 48;
/** How soon after a reply its echo could still arrive, and how soon the same words are a repeat. */
const ECHO = 6000;
const REPEAT = 4000;

export default function VoiceControls({
  sim,
  id,
  busy,
  onHeard,
}: {
  sim: Simulation;
  id: PersonId;
  /** While a reply is being worked out. */
  busy: boolean;
  onHeard: (text: string) => void;
}) {
  const chats = sim.chatsWith(id);
  const [aloud, setAloud] = useState(wanted);
  const [muted, setMuted] = useState(true);
  const [open, setOpen] = useState(false);
  const [lang, setLang] = useState<Lang>(() => {
    const last = chats.filter((c) => c.from === 'you' && !saysNoLanguage(c.text)).at(-1);
    return last ? langOf(last.text) : 'en';
  });
  const [ears, setEars] = useState<Ears>({ by: 'checking' });
  const [speaking, setSpeaking] = useState(false);
  const [working, setWorking] = useState(false);
  const [hearingYou, setHearingYou] = useState(false);
  const [live, setLive] = useState('');
  const [note, setNote] = useState('');
  const [devices, setDevices] = useState<Device[]>([]);
  const [device, setDevice] = useState('');
  const [using, setUsing] = useState('');
  const said = useRef(chats.length);
  const heard = useRef(onHeard);
  const language = useRef(lang);
  /** Shut while a reply is awaited or read, so that it is not taken for the visitor. */
  const gate = useRef({ busy, speaking: false, working: false });
  const reading = useRef(0);
  const spokenLast = useRef({ text: '', until: -Infinity });
  const sentLast = useRef({ text: '', at: -Infinity });
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const canvas = useRef<HTMLCanvasElement>(null);
  const levels = useRef<number[]>([]);
  useEffect(() => {
    heard.current = onHeard;
    language.current = lang;
    gate.current.busy = busy;
  });

  const draw = useCallback((level: number) => {
    const all = levels.current;
    all.push(level);
    if (all.length > BARS) all.shift();
    const c = canvas.current;
    const g = c?.getContext('2d');
    if (!c || !g) return;
    g.clearRect(0, 0, c.width, c.height);
    g.fillStyle = getComputedStyle(c).color;
    const step = c.width / BARS;
    all.forEach((v, i) => {
      const h = Math.max(2, Math.min(1, Math.sqrt(v) * 2.4) * c.height);
      g.fillRect(i * step, (c.height - h) / 2, step * 0.6, h);
    });
  }, []);

  const deliver = useCallback((text: string) => {
    const as = language.current === 'hinglish' ? romanize(text) : text;
    setLive('');
    const now = performance.now();
    if (now < spokenLast.current.until + ECHO && echoes(as, spokenLast.current.text))
      return setNote('I left out what sounded like the resident’s own voice.');
    if (now < sentLast.current.at + REPEAT && sameWords(as, sentLast.current.text)) return;
    sentLast.current = { text: as, at: now };
    setNote('');
    heard.current(as);
  }, []);

  const quiet = useCallback(() => {
    reading.current += 1;
    clearTimeout(timer.current);
    spokenLast.current.until = Math.min(spokenLast.current.until, performance.now());
    hush();
    sim.showVoice(null);
    gate.current.speaking = false;
    setSpeaking(false);
  }, [sim]);

  // Who can listen: the model on this computer first, then the browser's own.
  useEffect(() => {
    let current = true;
    void (async () => {
      const model = await localModel();
      if (model) return current && setEars({ by: 'model', model });
      const browser = await hearing(tagOf(lang));
      if (current)
        setEars({
          by: browser === 'ready' ? 'browser' : browser === 'needs-pack' ? browser : 'nothing',
        });
    })();
    return () => {
      current = false;
    };
  }, [lang]);

  // New replies are read out, and the resident's mouth moves while they are.
  useEffect(() => {
    const fresh = chats.slice(said.current).filter((c) => c.from === 'them');
    said.current = chats.length;
    const last = fresh.at(-1);
    if (!aloud || !last) return;
    const spoken = langOf(last.text);
    const turn = ++reading.current;
    const done = () => {
      // A line cut off by the next one has nothing more to say about the microphone.
      if (turn !== reading.current) return;
      reading.current += 1;
      clearTimeout(timer.current);
      spokenLast.current.until = performance.now();
      sim.showVoice({ who: id });
      timer.current = setTimeout(() => {
        gate.current.speaking = false;
        setSpeaking(false);
      }, TAIL);
    };
    gate.current.speaking = true;
    spokenLast.current = { text: last.text, until: Infinity };
    const could = speak(last.text, spoken, isWoman(id), {
      start: () => {
        sim.showVoice({ who: id, text: last.text });
        setSpeaking(true);
      },
      end: done,
    });
    queueMicrotask(() => {
      if (could) return setSpeaking(true);
      spokenLast.current.until = -Infinity;
      gate.current.speaking = false;
      setNote(
        `This computer has no installed voice for ${spoken === 'hi' ? 'Hindi' : 'English'}, so the reply is shown only.`
      );
    });
    // Some voices never say they have finished.
    clearTimeout(timer.current);
    if (could) timer.current = setTimeout(done, 5000 + last.text.length * 120);
  }, [chats.length, aloud, id, sim]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => quiet, [quiet]);

  // The open microphone. It lasts until muted or the call ends.
  const by = ears.by;
  useEffect(() => {
    if (muted || (by !== 'model' && by !== 'browser')) return;
    const session = new AbortController();
    // The model is loaded while the microphone opens, so that the first sentence does not wait.
    if (by === 'model') void localModel(true);
    const off = () => session.signal.aborted;
    const cut = segmenter();
    const gates = gate.current;
    let mic: OpenMic | null = null;
    let frames = 0;
    let loudest = 0;
    let spoke = false;
    let turn = 0;
    let guessing = false;
    const fail = (why: string) => {
      setNote(why);
      setMuted(true);
    };
    const failedToHear = () =>
      setNote(
        'The speech model on this computer did not answer. Say it again, or type. Check that CHRONOVILLE is still running.'
      );
    const of = () => (language.current === 'en' ? 'en' : 'hi');
    const sentence = async (audio: Float32Array) => {
      turn += 1;
      gates.working = true;
      setWorking(true);
      try {
        const text = await transcribe(audio, of(), session.signal);
        if (off()) return;
        if (text) deliver(text);
        else {
          setLive('');
          setNote('I heard a sound but could not make out any words. Please say it again.');
        }
      } catch {
        if (!off()) failedToHear();
      } finally {
        gates.working = false;
        if (!off()) setWorking(false);
      }
    };
    const soFar = async (audio: Float32Array) => {
      if (guessing) return;
      guessing = true;
      const mine = turn;
      try {
        const text = await transcribe(audio, of(), session.signal);
        if (!off() && mine === turn && text)
          setLive(language.current === 'hinglish' ? romanize(text) : text);
      } catch {
        // The finished sentence says if something is wrong.
      } finally {
        guessing = false;
      }
    };
    const onFrame = (samples: Float32Array) => {
      if (off()) return;
      const level = loudness(samples);
      const shut = gates.busy || gates.speaking || gates.working;
      draw(shut ? 0 : level);
      frames += 1;
      loudest = Math.max(loudest, level);
      // About four seconds, and then twelve.
      if (frames === 62 && loudest < 0.0008)
        setNote(
          'The microphone is sending only silence. Choose another microphone, or raise its input volume in System Settings → Sound → Input.'
        );
      else if (frames === 190 && !spoke && loudest >= 0.0008)
        setNote('The microphone works, but I have not heard speech. Speak a little closer.');
      if (shut) {
        cut.reset();
        return setHearingYou(false);
      }
      if (by !== 'model') return;
      const part = cut.push(samples);
      if (!part) return;
      if (part.type === 'start') {
        spoke = true;
        setNote('');
        setHearingYou(true);
      } else if (part.type === 'partial') void soFar(part.audio!);
      else {
        setHearingYou(false);
        if (part.type === 'end') void sentence(part.audio!);
        else setLive('');
      }
    };
    void (async () => {
      try {
        const opened = await openMic(device, onFrame, () =>
          fail('The microphone was disconnected. Connect it and unmute again.')
        );
        if (off()) return opened.stop();
        mic = opened;
        setOpen(true);
        setUsing(opened.label);
        setDevices(await microphones());
        setTimeout(() => {
          if (!off() && !frames)
            fail('No sound is arriving from the microphone. Unmute to try again, or type.');
        }, 3000);
      } catch (e) {
        if (off()) return;
        const name = (e as Error).name;
        if (name === 'OverconstrainedError') setDevice('');
        fail(micError(name));
      }
    })();
    return () => {
      session.abort();
      mic?.stop();
      gates.working = false;
      levels.current = [];
      draw(0);
      setOpen(false);
      setWorking(false);
      setHearingYou(false);
      setLive('');
    };
  }, [muted, by, device, deliver, draw]);

  // Where the browser does the hearing, it is stopped while a reply is awaited or read.
  const browsing = open && ears.by === 'browser' && !speaking && !busy;
  useEffect(() => {
    if (!browsing) return;
    return listen(
      tagOf(lang),
      deliver,
      (why) => {
        setNote(why);
        setMuted(true);
      },
      setLive
    );
  }, [browsing, lang, deliver]);

  const toggleMic = () => {
    setNote('');
    // Speaking to someone, one expects to be spoken back to.
    if (muted && canSpeak() && !aloud) {
      said.current = chats.length;
      setAloud(true);
      remember(true);
    }
    setMuted(!muted);
  };
  const toggleAloud = () => {
    const next = !aloud;
    setAloud(next);
    setNote('');
    remember(next);
    if (!next) quiet();
  };

  const state = muted
    ? 'Microphone off'
    : !open
      ? 'Starting the microphone…'
      : speaking
        ? 'Speaking'
        : working || busy
          ? 'Processing'
          : hearingYou
            ? 'Listening: I hear you'
            : 'Listening';
  const usable = ears.by === 'model' || ears.by === 'browser';
  const help =
    ears.by === 'checking'
      ? 'Checking what this computer can do…'
      : ears.by === 'needs-pack'
        ? 'Voice typing needs a speech pack from your browser, a one-time download.'
        : ears.by === 'nothing'
          ? 'Nothing here can turn speech into text on your computer. Run CHRONOVILLE on this Mac with whisper.cpp installed, or type.'
          : muted
            ? 'Unmute and speak. A short pause sends it. Your voice stays on this computer.'
            : ears.by === 'model' && lang !== 'en' && ears.model === 'base'
              ? 'Hindi is often misheard by the basic speech model here.'
              : '';

  return (
    <div className="cs-voice">
      <button
        type="button"
        className="cs-btn"
        aria-pressed={!muted}
        aria-label={muted ? 'Unmute mic' : 'Mute mic'}
        disabled={!usable}
        onClick={toggleMic}
      >
        {muted ? <MicOff aria-hidden="true" /> : <Mic aria-hidden="true" />}
        <span>{muted ? 'Unmute mic' : 'Mute mic'}</span>
      </button>
      <button
        type="button"
        className="cs-btn"
        aria-pressed={aloud}
        aria-label="Spoken replies"
        disabled={!canSpeak()}
        onClick={toggleAloud}
      >
        {aloud ? <Volume2 aria-hidden="true" /> : <VolumeX aria-hidden="true" />}
        <span>Spoken replies</span>
      </button>
      <select
        aria-label="Language you speak"
        value={lang}
        onChange={(e) => {
          if (ears.by !== 'model') setMuted(true);
          setLang(e.target.value as Lang);
        }}
      >
        <option value="en">English</option>
        <option value="hinglish">Hinglish</option>
        <option value="hi">हिन्दी</option>
      </select>
      {devices.length > 1 && (
        <select
          aria-label="Microphone"
          className="cs-voice__device"
          value={device}
          onChange={(e) => setDevice(e.target.value)}
        >
          <option value="">Default microphone</option>
          {devices.map((d) => (
            <option key={d.id} value={d.id}>
              {d.label}
            </option>
          ))}
        </select>
      )}
      <div className="cs-voice__meter" hidden={muted}>
        <p className="cs-voice__state" role="status" data-state={state.split(/[ :]/)[0]}>
          {state}
        </p>
        <canvas
          ref={canvas}
          className="cs-voice__wave"
          width={288}
          height={28}
          title={using}
          aria-hidden="true"
        />
      </div>
      {live && <p className="cs-voice__live">You: {live}</p>}
      {note ? (
        <p role="alert" className="cs-voice__note">
          {note}
        </p>
      ) : (
        help && <p className="cs-quiet">{help}</p>
      )}
      {ears.by === 'needs-pack' && (
        <button
          type="button"
          className="cs-btn"
          onClick={() => {
            setEars({ by: 'checking' });
            void fetchPack(tagOf(lang)).then(async (ok) => {
              const now = await hearing(tagOf(lang));
              setEars({
                by: now === 'ready' ? 'browser' : now === 'needs-pack' ? now : 'nothing',
              });
              if (!ok) setNote('The speech pack could not be installed. Please type.');
            });
          }}
        >
          Download speech pack
        </button>
      )}
    </div>
  );
}
