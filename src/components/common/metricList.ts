import { rupees } from '../../data/residents';
import type { CityStats } from '../../sim/engine';

const percent = (n: number) => `${Math.round(n)}%`;

export const METRICS: ReadonlyArray<{
  key: keyof CityStats;
  label: string;
  max: number;
  format: (n: number) => string;
}> = [
  { key: 'employment', label: 'Employment', max: 100, format: percent },
  { key: 'income', label: 'Average income', max: 70000, format: rupees },
  { key: 'happiness', label: 'Happiness', max: 100, format: (n) => `${Math.round(n)}/100` },
  { key: 'education', label: 'Education access', max: 100, format: percent },
  { key: 'healthcare', label: 'Healthcare access', max: 100, format: percent },
  {
    key: 'business',
    label: 'Local business visits / week',
    max: 60,
    format: (n) => `${Math.round(n)}`,
  },
];
export type Metric = (typeof METRICS)[number];
