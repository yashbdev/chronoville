import {
  ArrowRight,
  FastForward,
  GitBranch,
  History,
  Pause,
  Play,
  Rewind,
  RotateCcw,
  Undo2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { DECISIONS, DECISION_IDS, type DecisionId } from '../../data/decisions';
import { RESIDENTS } from '../../data/residents';
import { DECISION_DAY, LAST_DAY, SNAPSHOTS, cityEvents, residentState } from '../../sim/engine';
import { otherThan, useSim, type Branch } from '../../sim/store';
import { scrollToId } from '../../sim/ui';
import CityWorld, { type Light } from '../art/CityWorld';
import Portrait from '../art/Portrait';
import Heading from '../common/Heading';
import Scene from '../common/Scene';

const lightFor = (day: number): Light =>
  day < 5 ? 'day' : day < 10 ? 'afternoon' : day < 30 ? 'dusk' : 'night';
const dayX = (day: number) => 40 + ((day - 1) / (LAST_DAY - 1)) * 720;

export default function TimeTravel() {
  const sim = useSim();
  const { branch, timelineA, timelineB, days } = sim;
  const day = days[branch];
  const decision = branch === 'B' && timelineB ? timelineB : timelineA;
  const [direction, setDirection] = useState<0 | 1 | -1>(0);
  const [speed, setSpeed] = useState(1);
  const [history, setHistory] = useState(false);
  const [choice, setChoice] = useState<DecisionId | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const alternate = choice && choice !== timelineA ? choice : (timelineB ?? otherThan(timelineA));
  const { setDay } = sim;

  useEffect(() => {
    if (!direction) return;
    const t = setTimeout(() => {
      const next = day + direction;
      if (next < 1 || next > LAST_DAY) setDirection(0);
      else setDay(next);
    }, 600 / speed);
    return () => clearTimeout(t);
  }, [direction, speed, day, setDay]);

  // Playback stops once the controls scroll away.
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => !e.isIntersecting && setDirection(0));
    io.observe(root.current!);
    return () => io.disconnect();
  }, []);

  const travel = (d: number) => {
    setDirection(0);
    setDay(d);
  };
  const play = (dir: 1 | -1) => {
    if (dir === 1 && day === LAST_DAY) setDay(1);
    setDirection(dir);
  };
  const goBranch = (b: Branch) => {
    setDirection(0);
    sim.setBranch(b);
  };

  const events = cityEvents(decision, day).slice().reverse();
  const snapshot = [...SNAPSHOTS].reverse().find((s) => day >= s.day)!;

  return (
    <Scene id="time-travel" className="travel">
      <Heading
        id="time-travel"
        title="What If You Chose Differently?"
        sub="Go back in time. Change one decision. Discover a completely different future."
      />

      <div ref={root}>
        <div className={`portal portal--${branch}`} data-reveal>
          <svg className="portal__rings" viewBox="0 0 600 600" aria-hidden="true">
            <defs>
              <linearGradient id="trail" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#00e5ff" />
                <stop offset="1" stopColor="#8650f7" />
              </linearGradient>
            </defs>
            <g className="spin amb">
              <circle
                cx="300"
                cy="300"
                r="272"
                pathLength="100"
                stroke="url(#trail)"
                strokeWidth="5"
                strokeDasharray="30 20"
              />
            </g>
            <g className="spin spin--reverse amb">
              <circle cx="300" cy="300" r="288" stroke="#b49aff" strokeOpacity="0.45" />
              <circle cx="588" cy="300" r="5" fill="#00e5ff" stroke="none" />
              <circle cx="12" cy="300" r="3" fill="#ff96d5" stroke="none" />
            </g>
            <circle cx="300" cy="300" r="256" stroke="#fff" strokeOpacity="0.5" />
          </svg>
          <div className="portal__window">
            <CityWorld
              variant="lot"
              light={lightFor(day)}
              decision={day >= 10 ? decision : null}
              ghost={day >= DECISION_DAY && day < 10 ? decision : null}
            />
          </div>
          <p className="portal__day" aria-live="polite">
            <b>Day {day}</b>
            <span>{snapshot.label}</span>
          </p>
        </div>

        <div className="controls panel panel--glass">
          <div className="tabs-row" role="group" aria-label="Active timeline">
            <button
              type="button"
              className="chip chip--a"
              aria-pressed={branch === 'A'}
              onClick={() => goBranch('A')}
            >
              Timeline A: {DECISIONS[timelineA].title}
            </button>
            <button
              type="button"
              className="chip chip--b"
              aria-pressed={branch === 'B'}
              onClick={() => goBranch('B')}
              disabled={!timelineB}
            >
              Timeline B: {timelineB ? DECISIONS[timelineB].title : 'not created yet'}
            </button>
          </div>

          <div className="transport">
            <button
              type="button"
              className="icon-btn"
              aria-label="Rewind (play backwards)"
              aria-pressed={direction === -1}
              disabled={day === 1}
              onClick={() => play(-1)}
            >
              <Rewind aria-hidden="true" />
            </button>
            <button
              type="button"
              className="icon-btn icon-btn--big"
              aria-label="Play"
              aria-pressed={direction === 1}
              onClick={() => play(1)}
            >
              <Play aria-hidden="true" />
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label="Pause playback"
              disabled={!direction}
              onClick={() => setDirection(0)}
            >
              <Pause aria-hidden="true" />
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label="Fast-forward to next snapshot"
              disabled={day === LAST_DAY}
              onClick={() => travel(SNAPSHOTS.find((s) => s.day > day)!.day)}
            >
              <FastForward aria-hidden="true" />
            </button>
            <label className="speed">
              Speed
              <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
                <option value={1}>1×</option>
                <option value={2}>2×</option>
                <option value={4}>4×</option>
              </select>
            </label>
          </div>

          <input
            type="range"
            min={1}
            max={LAST_DAY}
            value={day}
            onChange={(e) => travel(Number(e.target.value))}
            aria-label="Day"
            aria-valuetext={`Day ${day}, ${snapshot.label}`}
          />
          <ol className="snapshots">
            {SNAPSHOTS.map((s) => (
              <li key={s.day}>
                <button
                  type="button"
                  aria-current={snapshot.day === s.day ? 'step' : undefined}
                  onClick={() => travel(s.day)}
                >
                  <b>Day {s.day}</b>
                  <span>{s.label}</span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      </div>

      <div className="panel panel--glass branching" data-reveal>
        <svg
          viewBox="0 0 800 170"
          className="branches"
          role="img"
          aria-label={
            timelineB
              ? 'The timeline splits in two at Day 5.'
              : 'A single timeline from Day 1 to Day 30.'
          }
        >
          <path d={`M40 55 H760`} className="branches__a" />
          {timelineB && (
            <path
              key={timelineB}
              d={`M${dayX(DECISION_DAY)} 55 C${dayX(8)} 55 ${dayX(8)} 125 ${dayX(12)} 125 H760`}
              className="branches__b"
              pathLength="1"
            />
          )}
          {SNAPSHOTS.map((s) => (
            <g key={s.day}>
              <circle cx={dayX(s.day)} cy="55" r="6" className="branches__node" />
              <text x={dayX(s.day)} y="28">
                Day {s.day}
              </text>
            </g>
          ))}
          <circle
            className="branches__now"
            r="11"
            cx={dayX(day)}
            cy={
              branch === 'B' && day >= 12
                ? 125
                : branch === 'B' && day > 5
                  ? 55 + ((day - 5) / 7) * 70
                  : 55
            }
          />
          <text x="760" y="82" textAnchor="end" className="branches__key-a">
            A · {DECISIONS[timelineA].title}
          </text>
          {timelineB && (
            <text x="760" y="156" textAnchor="end" className="branches__key-b">
              B · {DECISIONS[timelineB].title}
            </text>
          )}
        </svg>

        <fieldset className="alt">
          <legend>At Day 5, decide differently</legend>
          {DECISION_IDS.filter((d) => d !== timelineA).map((d) => (
            <label key={d} className="chip">
              <input
                type="radio"
                name="alternate"
                checked={alternate === d}
                onChange={() => setChoice(d)}
              />
              {DECISIONS[d].title}
            </label>
          ))}
        </fieldset>

        <div className="actions">
          <button
            type="button"
            className="pill"
            onClick={() => {
              setDirection(0);
              sim.createAlternate(alternate);
            }}
          >
            <GitBranch aria-hidden="true" /> Create Alternate Timeline
          </button>
          <button
            type="button"
            className="pill pill--ghost"
            onClick={() => goBranch('A')}
            disabled={branch === 'A'}
          >
            <Undo2 aria-hidden="true" /> Return to Original
          </button>
          <button
            type="button"
            className="pill pill--ghost"
            aria-expanded={history}
            aria-controls="timeline-history"
            onClick={() => setHistory((v) => !v)}
          >
            <History aria-hidden="true" /> View Timeline History
          </button>
          <button type="button" className="pill pill--ghost" onClick={() => scrollToId('compare')}>
            Compare Futures <ArrowRight aria-hidden="true" />
          </button>
          <button
            type="button"
            className="pill pill--ghost"
            onClick={() => {
              setDirection(0);
              setChoice(null);
              sim.resetTimelines();
            }}
          >
            <RotateCcw aria-hidden="true" /> Reset Timeline
          </button>
        </div>

        <div id="timeline-history" className="histories" hidden={!history}>
          {(
            [
              ['A', timelineA],
              ['B', timelineB],
            ] as const
          ).map(([key, d]) => (
            <div key={key} className={`histories__col histories__col--${key}`}>
              <h3>Timeline {key}</h3>
              {d ? (
                <ol className="feed" tabIndex={0} aria-label={`Timeline ${key} events`}>
                  {cityEvents(d, days[key]).map((e) => (
                    <li key={e.id}>
                      <span>Day {e.day}</span>
                      {e.text}
                    </li>
                  ))}
                </ol>
              ) : (
                <p>Create an alternate timeline to see a second history.</p>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="split">
        <div className="panel panel--glass">
          <h3>Residents on Day {day}</h3>
          <ul className="activities" tabIndex={0} aria-label="Resident activities">
            {RESIDENTS.map((r) => (
              <li key={r.id}>
                <Portrait look={r.look} />
                <span>
                  <b>{r.name}</b>
                  {residentState(r.id, decision, day).activity}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div className="panel panel--glass">
          <h3>Events so far</h3>
          <ol className="feed" tabIndex={0} aria-label="Historical events">
            {events.map((e) => (
              <li key={e.id}>
                <span>Day {e.day}</span>
                {e.text}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </Scene>
  );
}
