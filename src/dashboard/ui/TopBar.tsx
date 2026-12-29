import {
  Check,
  ChevronDown,
  CloudMoon,
  CloudRain,
  CloudSun,
  GitBranch,
  Maximize,
  Minimize,
  Moon,
  Save,
  Settings2,
  Sun,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import ChronovilleLogo from '../../components/Logo/ChronovilleLogo';
import { clock, dayOf, isNight, shortDate, weatherAt } from '../sim/calendar';
import type { Simulation, TimelineId } from '../sim/simulation';
import Glass from './Glass';
import type { AiService } from '../ai/service';
import { AiStatus } from './AiParts';
import { BranchTitle, Letter } from './Branching';
import { titleOf, treeRows } from '../sim/branches';
import { colourOf, useSim } from './useSim';

type Props = {
  ai: AiService;
  sim: Simulation;
  lens: boolean;
  saving: boolean;
  onHome: () => void;
  onSave: () => void;
  onSettings: () => void;
  onSwitch: (id: TimelineId) => void;
};

function useFullscreen() {
  const [full, setFull] = useState(() => !!document.fullscreenElement);
  useEffect(() => {
    const onChange = () => setFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);
  const toggle = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen().catch(() => {});
  };
  return [full, toggle] as const;
}

export default function TopBar({
  sim,
  ai,
  lens,
  saving,
  onHome,
  onSave,
  onSettings,
  onSwitch,
}: Props) {
  useSim(sim);
  const [open, setOpen] = useState(false);
  const [full, toggleFull] = useFullscreen();
  const bar = useRef<HTMLElement>(null);
  const { minute, seed } = sim.state;
  const night = isNight(minute);
  const weather = weatherAt(seed, minute);
  const Sky =
    weather === 'rain'
      ? CloudRain
      : weather === 'cloudy'
        ? night
          ? CloudMoon
          : CloudSun
        : night
          ? Moon
          : Sun;
  const active = sim.world.active;

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (
        e instanceof KeyboardEvent ? e.key === 'Escape' : !bar.current?.contains(e.target as Node)
      )
        setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);

  return (
    <header className="cs-top" ref={bar}>
      <Glass className="cs-cap cs-brand" lens={lens}>
        <button type="button" onClick={onHome} aria-label="Chronoville, return to homepage">
          <ChronovilleLogo className="cs-logo" />
          <span>CHRONOVILLE</span>
        </button>
      </Glass>

      <Glass
        className="cs-cap cs-when"
        lens={lens}
        aria-label="Simulation date and time"
        role="group"
      >
        <Sky aria-hidden="true" className={night ? 'is-moon' : 'is-sun'} />
        <span className="sr-only">
          {weather}, {night ? 'night' : 'day'}
        </span>
        <span className="cs-date">
          <b>{shortDate(minute)}</b>
          <span>Day {dayOf(minute)}</span>
        </span>
        <time className="cs-clock">{clock(minute)}</time>
      </Glass>

      <Glass className="cs-cap cs-tools" lens={lens}>
        <AiStatus ai={ai} />
        <button
          type="button"
          className="cs-timeline-pick"
          aria-expanded={open}
          aria-haspopup="true"
          aria-label={`Timeline ${active}${sim.timeline.name ? `, ${sim.timeline.name}` : ''}. Change timeline`}
          data-tip={`On show: ${titleOf(sim.timeline)}`}
          onClick={() => setOpen((v) => !v)}
        >
          <i style={{ background: colourOf(active) }} />
          <span>
            {!sim.timeline.name && <em>Timeline </em>}
            <b>{active}</b>
            {sim.timeline.name && <small>{sim.timeline.name}</small>}
          </span>
          <ChevronDown aria-hidden="true" />
        </button>
        <button
          type="button"
          className="cs-icon"
          onClick={onSave}
          disabled={saving}
          aria-label="Save simulation"
          data-tip="Save in this browser"
        >
          <Save aria-hidden="true" />
        </button>
        {document.fullscreenEnabled && (
          <button
            type="button"
            className="cs-icon cs-full"
            onClick={toggleFull}
            aria-label={full ? 'Exit fullscreen' : 'Fullscreen'}
            data-tip={full ? 'Exit fullscreen' : 'Fullscreen'}
          >
            {full ? <Minimize aria-hidden="true" /> : <Maximize aria-hidden="true" />}
          </button>
        )}
        <button
          type="button"
          className="cs-icon"
          onClick={onSettings}
          aria-label="Settings"
          data-tip="Settings and saves"
        >
          <Settings2 aria-hidden="true" />
        </button>
      </Glass>
      {open && (
        <Glass className="cs-pop" role="group" aria-label="Timelines">
          {treeRows(sim.world).map(({ t }) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={t.id === active}
              onClick={() => {
                onSwitch(t.id);
                setOpen(false);
              }}
            >
              <Letter id={t.id} />
              <span>
                <BranchTitle t={t} />
                <small>
                  {t.parent
                    ? `Left ${t.parent} on ${shortDate(t.from)}, ${clock(t.from)}`
                    : 'The original'}
                </small>
              </span>
              {t.id === active && <Check aria-hidden="true" />}
            </button>
          ))}
          {sim.world.timelines.length === 1 && (
            <p>
              <GitBranch aria-hidden="true" /> Create a branch below to explore a different future.
            </p>
          )}
        </Glass>
      )}
    </header>
  );
}
