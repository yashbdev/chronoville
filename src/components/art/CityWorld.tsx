/**
 * The neighbourhood shown in the interactive sections: a still of the shared
 * 3D scene, with residents and vehicles moving across it as rendered sprites.
 */
import { useRef } from 'react';
import { RESIDENTS, type ResidentId } from '../../data/residents';
import { useRender, type Stills } from '../../hooks/useRender';
import CityWorldDrawn, { type Light, type Props } from './CityWorldDrawn';

export type { Light };

type VehicleKind = 'car' | 'shuttle' | 'ambulance';

function Vehicle({
  lane,
  color,
  dur,
  delay,
  reverse,
  kind = 'car',
}: {
  lane: 'back' | 'front';
  color: string;
  dur: number;
  delay: number;
  reverse?: boolean;
  kind?: VehicleKind;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const { url } = useRender(ref, `car:${kind}:${color}`, (s) => s.vehicleURL(kind, color));
  return (
    <span
      ref={ref}
      className={`cw-car cw-car--${lane}${reverse ? ' cw-car--reverse' : ''} amb`}
      style={{ animationDuration: `${dur}s`, animationDelay: `${delay}s` }}
    >
      {url && <img src={url} alt="" />}
    </span>
  );
}

function Walker({ id, index }: { id: ResidentId; index: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const { url } = useRender(ref, `walk:${id}`, (s: Stills) => s.walkURL(id));
  const back = index % 2 === 1;
  return (
    <span
      ref={ref}
      className={`cw-walker cw-walker--${back ? 'back' : 'front'}${back ? ' cw-walker--reverse' : ''} amb`}
      style={{ animationDuration: `${54 + index * 7}s`, animationDelay: `${-index * 11.3}s` }}
    >
      {url && (
        <i
          className="cw-step amb"
          style={{ backgroundImage: `url(${url})`, animationDelay: `${-index * 0.21}s` }}
        />
      )}
    </span>
  );
}

export default function CityWorld(props: Props) {
  const {
    variant = 'street',
    decision = null,
    light = 'day',
    ghost = null,
    className = '',
  } = props;
  const ref = useRef<HTMLDivElement>(null);
  const plot = variant === 'lot' && !decision && !ghost;
  const bg = useRender(ref, `bg:${variant}:${light}:${plot}`, (s) =>
    s.backdropURL(variant, light, plot)
  );
  const shown = variant === 'lot' ? (decision ?? ghost) : null;
  const building = useRender(ref, shown ? `dev:${shown}:${light}:${!decision}` : '', (s) =>
    s.developmentURL(shown!, light, !decision)
  );

  if (bg.failed) return <CityWorldDrawn {...props} />;

  const people = RESIDENTS.slice(0, decision ? 9 : 6);
  return (
    <div
      ref={ref}
      className={`cw cw--${light} ${className}`}
      data-ready={bg.ready}
      aria-hidden="true"
    >
      <div className="cw-frame">
        {bg.url && <img className="cw-layer" src={bg.url} alt="" />}
        {plot && <span className="cw-plotsign">OPEN PLOT</span>}
        {shown && building.url && (
          <img
            key={`${shown}-${!decision}`}
            className={`cw-layer ${decision ? 'cw-rise' : 'cw-ghost'}`}
            src={building.url}
            alt=""
          />
        )}
        {people.map((r, i) => (
          <Walker key={r.id} id={r.id} index={i} />
        ))}
        <Vehicle lane="back" color="#3269ed" dur={17} delay={-3} />
        <Vehicle lane="front" color="#ff96d5" dur={23} delay={-11} reverse />
        {decision === 'company' && (
          <>
            <Vehicle lane="back" color="#00c9e6" dur={13} delay={-9} />
            <Vehicle lane="front" color="#8650f7" dur={15} delay={-2} reverse />
          </>
        )}
        {decision === 'university' && (
          <Vehicle lane="front" color="#ffb13d" dur={21} delay={-4} reverse kind="shuttle" />
        )}
        {decision === 'hospital' && (
          <Vehicle lane="back" color="#f4f6ff" dur={12} delay={-6} kind="ambulance" />
        )}
      </div>
      {(light === 'night' || light === 'dusk') && <span className="cw-stars" />}
    </div>
  );
}
