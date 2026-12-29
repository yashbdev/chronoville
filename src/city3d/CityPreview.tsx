/** Stand-alone prototype of the 3D city at `/#/city-preview`. The homepage does not use it yet. */
import {
  ArrowLeft,
  List,
  LocateFixed,
  Maximize,
  Minimize,
  Moon,
  Pause,
  Play,
  Rotate3d,
  Sun,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Component, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import cityImage from '@/assets/environment/city.avif';
import plateImage from '@/assets/environment/plate.avif';
import ChronovilleLogo from '@/components/Logo/ChronovilleLogo';
import { RESIDENTS, residentById } from '@/data/residents';
import CityCanvas from './CityCanvas';
import { PLACES } from './layout';
import type { CameraApi, Selection } from './types';
import './preview.css';

const hasWebGL = () => {
  if (location.hash.includes('nowebgl')) return false;
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
};

class Boundary extends Component<
  { onError: () => void; children: ReactNode },
  { failed: boolean }
> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override componentDidCatch() {
    this.props.onError();
  }
  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

function InfoPanel({
  selected,
  onClose,
}: {
  selected: NonNullable<Selection>;
  onClose: () => void;
}) {
  let title: string;
  let kind: string;
  let facts: Array<[string, string]>;
  if (selected.kind === 'resident') {
    const r = residentById(selected.id);
    title = r.name;
    kind = 'Resident';
    facts = [
      ['Occupation', r.occupation],
      ['Current activity', r.activity],
      ['Personal goal', r.goal],
    ];
  } else {
    const p = PLACES.find((x) => x.id === selected.id)!;
    title = p.name;
    kind = p.kind;
    facts = [
      ['About', p.about],
      ['Good to know', p.detail],
    ];
  }
  return (
    <aside className="c3d-info" aria-live="polite" aria-label={`${title} details`}>
      <button
        type="button"
        className="c3d-icon c3d-info__close"
        onClick={onClose}
        aria-label="Close details"
      >
        <X aria-hidden="true" />
      </button>
      <p className="c3d-info__kind">{kind}</p>
      <h2>{title}</h2>
      <dl>
        {facts.map(([term, value]) => (
          <div key={term}>
            <dt>{term}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <p className="c3d-fine">Fictional sample data.</p>
    </aside>
  );
}

export default function CityPreview() {
  const root = useRef<HTMLDivElement>(null);
  const camera = useRef<CameraApi>(null);
  const [reduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [webgl, setWebgl] = useState(hasWebGL);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(!reduced);
  const [night, setNight] = useState(false);
  const [selected, setSelected] = useState<Selection>(null);
  const [directory, setDirectory] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const canFullscreen = typeof document !== 'undefined' && document.fullscreenEnabled;

  useEffect(() => {
    const title = document.title;
    document.title = 'City Preview — CHRONOVILLE';
    window.scrollTo(0, 0);
    const onFullscreen = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFullscreen);
    return () => {
      document.title = title;
      document.body.style.cursor = '';
      document.removeEventListener('fullscreenchange', onFullscreen);
    };
  }, []);

  const reset = () => {
    setSelected(null);
    camera.current?.reset();
  };
  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void root.current?.requestFullscreen();
  };
  const pick = (next: Selection) => {
    setSelected(next);
    setDirectory(false);
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      setSelected(null);
      setDirectory(false);
    } else if (e.key === 'ArrowLeft') camera.current?.rotate(-0.35);
    else if (e.key === 'ArrowRight') camera.current?.rotate(0.35);
    else if (e.key === '+' || e.key === '=') camera.current?.zoom(0.82);
    else if (e.key === '-') camera.current?.zoom(1.22);
  };

  return (
    <main ref={root} className={`c3d${night ? ' c3d--night' : ''}`} onKeyDown={onKey}>
      {webgl ? (
        <div
          className="c3d-stage"
          tabIndex={0}
          role="application"
          aria-label="3D city. Drag or use arrow keys to rotate, scroll or plus and minus to zoom."
        >
          <Boundary onError={() => setWebgl(false)}>
            <CityCanvas
              cameraRef={camera}
              isNight={night}
              playing={playing}
              reduced={reduced}
              selected={selected}
              onSelect={pick}
              onReady={() => setReady(true)}
              onLost={() => setWebgl(false)}
            />
          </Boundary>
          {!ready && (
            <p className="c3d-loading" role="status">
              Building Chronoville…
            </p>
          )}
        </div>
      ) : (
        <div className="c3d-fallback">
          <img src={plateImage} alt="" />
          <img src={cityImage} alt="A painting of the floating city of Chronoville" />
          <p>
            3D graphics are not available in this browser, so here is the painted city. Places and
            residents are still listed below.
          </p>
        </div>
      )}

      <header className="c3d-top">
        <a className="c3d-button" href="#top" aria-label="Homepage">
          <ArrowLeft aria-hidden="true" /> <span>Homepage</span>
        </a>
        <h1>
          <ChronovilleLogo className="c3d-logo" />
          City Preview <em>Prototype</em>
        </h1>
        <button
          type="button"
          className="c3d-button"
          aria-expanded={directory}
          aria-controls="c3d-directory"
          aria-label="Directory"
          onClick={() => setDirectory((v) => !v)}
        >
          <List aria-hidden="true" /> <span>Directory</span>
        </button>
      </header>

      <nav
        id="c3d-directory"
        className="c3d-directory"
        aria-label="Places and residents"
        hidden={!directory && webgl}
      >
        <h2>Places</h2>
        <ul>
          {PLACES.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                aria-pressed={selected?.id === p.id}
                onClick={() => pick({ kind: 'place', id: p.id })}
              >
                {p.name}
              </button>
            </li>
          ))}
        </ul>
        <h2>Residents</h2>
        <ul>
          {RESIDENTS.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                aria-pressed={selected?.id === r.id}
                onClick={() => pick({ kind: 'resident', id: r.id })}
              >
                {r.name}
              </button>
            </li>
          ))}
        </ul>
      </nav>

      {selected && <InfoPanel selected={selected} onClose={() => setSelected(null)} />}

      {webgl && (
        <div className="c3d-controls">
          <p className="c3d-hint">
            Drag to rotate · Scroll or pinch to zoom · Tap a building or resident
          </p>
          <div className="c3d-toolbar" role="toolbar" aria-label="View controls">
            <button
              type="button"
              className="c3d-icon"
              onClick={() => setPlaying((v) => !v)}
              aria-label={playing ? 'Pause animation' : 'Play animation'}
            >
              {playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
            </button>
            <button
              type="button"
              className="c3d-icon"
              onClick={() => setNight((v) => !v)}
              aria-label={night ? 'Switch to day' : 'Switch to night'}
            >
              {night ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
            </button>
            <button
              type="button"
              className="c3d-icon"
              onClick={() => camera.current?.zoom(0.8)}
              aria-label="Zoom in"
            >
              <ZoomIn aria-hidden="true" />
            </button>
            <button
              type="button"
              className="c3d-icon"
              onClick={() => camera.current?.zoom(1.25)}
              aria-label="Zoom out"
            >
              <ZoomOut aria-hidden="true" />
            </button>
            <button
              type="button"
              className="c3d-icon"
              onClick={() => camera.current?.rotate(Math.PI / 4)}
              aria-label="Turn the view"
            >
              <Rotate3d aria-hidden="true" />
            </button>
            <button type="button" className="c3d-icon" onClick={reset} aria-label="Reset camera">
              <LocateFixed aria-hidden="true" />
            </button>
            {canFullscreen && (
              <button
                type="button"
                className="c3d-icon"
                onClick={toggleFullscreen}
                aria-label={fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
              >
                {fullscreen ? <Minimize aria-hidden="true" /> : <Maximize aria-hidden="true" />}
              </button>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
