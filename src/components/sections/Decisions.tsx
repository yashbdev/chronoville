import { ArrowRight, Check, RotateCcw } from 'lucide-react';
import { useRef, useState } from 'react';
import { useRender } from '../../hooks/useRender';
import { DECISIONS, DECISION_IDS, type DecisionId } from '../../data/decisions';
import { residentById } from '../../data/residents';
import { cityEvents, cityStats } from '../../sim/engine';
import { useSim } from '../../sim/store';
import { scrollToId, useOpenProfile } from '../../sim/ui';
import { Hospital, Office, University } from '../art/buildings';
import CityWorld from '../art/CityWorld';
import Portrait from '../art/Portrait';
import Heading from '../common/Heading';
import { StatList } from '../common/Metrics';
import Scene from '../common/Scene';

export function BuildingPreview({ id }: { id: DecisionId }) {
  const ref = useRef<HTMLSpanElement>(null);
  const { url, failed } = useRender(ref, `card:${id}`, (s) => s.buildingURL(id));
  if (!failed)
    return (
      <span ref={ref} className="preview-art preview-art--3d" aria-hidden="true">
        {url && <img src={url} alt="" />}
      </span>
    );
  return (
    <svg
      viewBox="-112 -224 224 232"
      className="cw cw--day preview-art"
      aria-hidden="true"
      focusable="false"
    >
      <ellipse cx="0" cy="0" rx="106" ry="9" className="cw-ground" />
      {id === 'company' && <Office x={0} y={0} name="NORTHSTAR" />}
      {id === 'university' && <University x={0} y={0} s={0.98} />}
      {id === 'hospital' && <Hospital x={0} y={0} s={1.1} />}
    </svg>
  );
}

export default function Decisions() {
  const { applied, apply, resetExperiment } = useSim();
  const [picked, setPicked] = useState<DecisionId | null>(null);
  const openProfile = useOpenProfile();
  const selected = picked ?? applied;
  const decision = applied ? DECISIONS[applied] : null;
  const events = applied ? cityEvents(applied).filter((e) => e.day >= 5) : [];

  const reset = () => {
    setPicked(null);
    resetExperiment();
  };

  return (
    <Scene id="decisions" className="decisions">
      <Heading
        id="decisions"
        title="One Decision Changes Everything."
        sub="You control the conditions. They choose their future."
      />

      <div className="choices" role="group" aria-label="Choose a development" data-reveal>
        {DECISION_IDS.map((id) => (
          <button
            key={id}
            type="button"
            className="choice"
            aria-pressed={selected === id}
            onClick={() => {
              if (applied && applied !== id) resetExperiment();
              setPicked(id);
            }}
          >
            <BuildingPreview id={id} />
            <span className="choice__label">
              <small>{DECISIONS[id].number}</small>
              {DECISIONS[id].title}
            </span>
          </button>
        ))}
      </div>

      <div className="stage experiment" data-reveal>
        <CityWorld
          variant="lot"
          light="afternoon"
          decision={applied}
          ghost={applied ? null : selected}
        />
        <p className="stage__caption" role="status">
          {decision
            ? `${decision.building} is open. ${decision.summary}`
            : selected
              ? `Previewing ${DECISIONS[selected].building}. Apply the decision to build it.`
              : 'The centre plot is empty. Choose what to build.'}
        </p>
      </div>

      <div className="actions">
        <button
          type="button"
          className="pill pill--dark"
          disabled={!selected || applied === selected}
          onClick={() => selected && apply(selected)}
        >
          <Check aria-hidden="true" />{' '}
          {applied && applied === selected ? 'Decision Applied' : 'Apply Decision'}
        </button>
        <button type="button" className="pill pill--line" onClick={reset} disabled={!selected}>
          <RotateCcw aria-hidden="true" /> Reset Experiment
        </button>
        <button
          type="button"
          className="pill pill--line"
          onClick={() => scrollToId('compare')}
          disabled={!applied}
        >
          Compare Outcomes <ArrowRight aria-hidden="true" />
        </button>
      </div>
      <p className="badge">Interactive simulation preview — fictional outcomes.</p>

      {decision && (
        <ul className="reactions" key={decision.id} aria-label="Resident reactions">
          {decision.affected
            .filter((id) => decision.effects[id].reaction)
            .map((id, i) => (
              <li key={id} style={{ animationDelay: `${0.3 + i * 0.15}s` }}>
                <button
                  type="button"
                  onClick={() => openProfile(id)}
                  aria-label={`${residentById(id).name}: ${decision.effects[id].reaction} Open profile`}
                >
                  <Portrait look={residentById(id).look} />
                  <span>
                    <q>{decision.effects[id].reaction}</q>
                    <small>{residentById(id).name}</small>
                  </span>
                </button>
              </li>
            ))}
        </ul>
      )}

      <div className="split">
        <div className="panel">
          <h3>City statistics</h3>
          <p className="fine">
            {applied
              ? 'Projected at Day 30, compared with today.'
              : 'Today, averaged across all ten residents.'}
          </p>
          <StatList
            stats={cityStats(applied)}
            base={cityStats(null)}
            keys={['employment', 'income', 'happiness', 'education', 'healthcare']}
          />
        </div>
        <div className="panel panel--dark">
          <h3>Live event feed</h3>
          {decision ? (
            <>
              <ul className="highlights">
                {decision.highlights.map((h) => (
                  <li key={h}>{h}</li>
                ))}
              </ul>
              <ol className="feed" key={decision.id} tabIndex={0} aria-label="Events">
                {events.map((e, i) => (
                  <li key={e.id} style={{ animationDelay: `${i * 90}ms` }}>
                    <span>Day {e.day}</span>
                    {e.text}
                  </li>
                ))}
              </ol>
            </>
          ) : (
            <p>Apply a decision to watch the city respond.</p>
          )}
        </div>
      </div>
    </Scene>
  );
}
