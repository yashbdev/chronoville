import { ArrowLeftRight, ChevronsLeftRight, RotateCcw } from 'lucide-react';
import { useRef, useState, type PointerEvent } from 'react';
import { DECISIONS, DECISION_IDS, type DecisionId } from '../../data/decisions';
import { RESIDENTS, type ResidentId } from '../../data/residents';
import { cityStats, residentHistory } from '../../sim/engine';
import { otherThan, useSim } from '../../sim/store';
import CityWorld, { type Light } from '../art/CityWorld';
import Portrait from '../art/Portrait';
import AnimatedNumber from '../common/AnimatedNumber';
import Heading from '../common/Heading';
import { METRICS } from '../common/metricList';
import { Meter } from '../common/Metrics';
import Scene from '../common/Scene';

const LIGHT: Record<DecisionId, Light> = {
  company: 'dusk',
  university: 'afternoon',
  hospital: 'day',
};

export default function Compare() {
  const sim = useSim();
  const a = sim.timelineA;
  const b = sim.timelineB ?? otherThan(a);
  const [split, setSplit] = useState(50);
  const [who, setWho] = useState<ResidentId>('aarav');
  const frame = useRef<HTMLDivElement>(null);
  const stats = [cityStats(a), cityStats(b)];
  const [A, B] = [DECISIONS[a], DECISIONS[b]];

  const clamp = (v: number) => Math.min(100, Math.max(0, v));
  const drag = (e: PointerEvent) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const r = frame.current!.getBoundingClientRect();
    setSplit(clamp(((e.clientX - r.left) / r.width) * 100));
  };

  const biggest = METRICS.map((m) => ({
    m,
    gap: (stats[0][m.key] - stats[1][m.key]) / m.max,
  })).sort((x, y) => Math.abs(y.gap) - Math.abs(x.gap))[0];

  const picker = (key: 'A' | 'B') => (
    <label className={`picker picker--${key}`}>
      <span>Timeline {key}</span>
      <select
        value={key === 'A' ? a : b}
        onChange={(e) => sim.setTimeline(key, e.target.value as DecisionId)}
      >
        {DECISION_IDS.map((d) => (
          <option key={d} value={d}>
            {DECISIONS[d].title}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <Scene id="compare" className="compare" seam>
      <Heading
        id="compare"
        title="One World. Two Futures."
        sub="Discover how a single choice transforms an entire city."
      />

      <div className="pickers" data-reveal>
        {picker('A')}
        <button type="button" className="pill pill--ghost" onClick={sim.swapTimelines}>
          <ArrowLeftRight aria-hidden="true" /> Swap
          <span className="sr-only"> Timelines</span>
        </button>
        {picker('B')}
        <button
          type="button"
          className="pill pill--ghost"
          onClick={() => {
            sim.resetComparison();
            setSplit(50);
            setWho('aarav');
          }}
        >
          <RotateCcw aria-hidden="true" /> Reset
          <span className="sr-only"> Comparison</span>
        </button>
      </div>

      <div
        ref={frame}
        className="stage versus"
        data-reveal
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag(e);
        }}
        onPointerMove={drag}
      >
        <div className="versus__side versus__side--a">
          <CityWorld variant="lot" decision={a} light={LIGHT[a]} />
        </div>
        <div
          className="versus__side versus__side--b"
          style={{ clipPath: `inset(0 0 0 ${split}%)` }}
        >
          <CityWorld variant="lot" decision={b} light={LIGHT[b]} />
        </div>
        <p className="versus__tag versus__tag--a">
          <b>Timeline A</b>
          {A.title}
        </p>
        <p className="versus__tag versus__tag--b">
          <b>Timeline B</b>
          {B.title}
        </p>
        <div className="versus__divider" style={{ left: `${split}%` }}>
          <span
            role="slider"
            tabIndex={0}
            aria-label="Comparison divider"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(split)}
            aria-valuetext={`${Math.round(split)}% Timeline A visible`}
            onKeyDown={(e) => {
              const next = {
                ArrowLeft: split - 5,
                ArrowDown: split - 5,
                ArrowRight: split + 5,
                ArrowUp: split + 5,
                Home: 0,
                End: 100,
              }[e.key];
              if (next === undefined) return;
              e.preventDefault();
              setSplit(clamp(next));
            }}
          >
            <ChevronsLeftRight aria-hidden="true" />
          </span>
        </div>
      </div>

      <dl className="differences" data-reveal>
        {(
          [
            ['New building', 'building'],
            ['Jobs', 'jobs'],
            ['Transport', 'transport'],
          ] as const
        ).map(([label, key]) => (
          <div key={key}>
            <dt>{label}</dt>
            <dd className="tone-a">{A[key]}</dd>
            <dd className="tone-b">{B[key]}</dd>
          </div>
        ))}
      </dl>

      <dl className="duel" data-reveal>
        {METRICS.map((m) => (
          <div key={m.key}>
            <dt>{m.label}</dt>
            {stats.map((s, i) => (
              <dd key={i} className={i ? 'tone-b' : 'tone-a'}>
                <span className="sr-only">Timeline {i ? 'B' : 'A'}: </span>
                <Meter metric={m} value={s[m.key]} tone={i ? 'violet' : 'cyan'} />
                <b>
                  <AnimatedNumber value={s[m.key]} format={m.format} />
                </b>
              </dd>
            ))}
          </div>
        ))}
      </dl>

      <div className="panel panel--glass" data-reveal>
        <h3>Follow one resident</h3>
        <div className="faces" role="group" aria-label="Choose a resident to compare">
          {RESIDENTS.map((r) => (
            <button
              key={r.id}
              type="button"
              aria-pressed={who === r.id}
              onClick={() => setWho(r.id)}
            >
              <Portrait look={r.look} />
              <span>{r.name}</span>
            </button>
          ))}
        </div>
        <div className="histories" aria-live="polite">
          {(
            [
              ['A', a],
              ['B', b],
            ] as const
          ).map(([key, d]) => (
            <div key={key} className={`histories__col histories__col--${key}`}>
              <h4>Timeline {key}</h4>
              <p className="histories__lead">{DECISIONS[d].effects[who].outcome}</p>
              <ol className="feed">
                {residentHistory(who, d).map((e, i) => (
                  <li key={i}>
                    <span>Day {e.day}</span>
                    {e.text}
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      </div>

      <div className="why" data-reveal>
        <h3>Why the futures differ</h3>
        <p>
          <b className="tone-a">A:</b> {A.why}
        </p>
        <p>
          <b className="tone-b">B:</b> {B.why}
        </p>
        <p>
          The widest gap is in {biggest.m.label.toLowerCase()}:{' '}
          {biggest.m.format(stats[0][biggest.m.key])} in A against{' '}
          {biggest.m.format(stats[1][biggest.m.key])} in B.
        </p>
        <p className="fine">
          Fictional, rule-based outcomes at Day 30. These are not predictions about the real world.
          {!sim.timelineB && ' Timeline B is a default until you create one in Time Travel.'}
        </p>
      </div>
    </Scene>
  );
}
