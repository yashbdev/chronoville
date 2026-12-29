import { rupees } from '../../data/residents';
import type { CityStats } from '../../sim/engine';
import AnimatedNumber from './AnimatedNumber';
import { METRICS, type Metric } from './metricList';

export function Meter({
  metric,
  value,
  tone = 'cyan',
}: {
  metric: Metric;
  value: number;
  tone?: 'cyan' | 'violet';
}) {
  return (
    <span className={`meter meter--${tone}`} aria-hidden="true">
      <span style={{ transform: `scaleX(${Math.min(1, value / metric.max)})` }} />
    </span>
  );
}

export function StatList({
  stats,
  base,
  keys,
}: {
  stats: CityStats;
  base: CityStats;
  keys?: Array<keyof CityStats>;
}) {
  return (
    <dl className="stats">
      {METRICS.filter((m) => !keys || keys.includes(m.key)).map((m) => {
        const delta = Math.round(stats[m.key] - base[m.key]);
        return (
          <div key={m.key} className="stat">
            <dt>{m.label}</dt>
            <dd>
              <AnimatedNumber value={stats[m.key]} format={m.format} />
              {delta !== 0 && (
                <small className="stat__delta">
                  {delta > 0 ? '+' : '−'}
                  {m.key === 'income' ? rupees(Math.abs(delta)) : Math.abs(delta)}
                </small>
              )}
            </dd>
            <Meter metric={m} value={stats[m.key]} />
          </div>
        );
      })}
    </dl>
  );
}
