import { DECISION_IDS, type DecisionId } from '../data/decisions';

export type DemoSave = {
  version: 1;
  city: string;
  day: number;
  hour: number;
  decision: DecisionId | null;
  decidedDay: number;
};

const KEY = 'chronoville:demo-save';

const isSave = (v: unknown): v is DemoSave => {
  const s = v as DemoSave;
  return (
    !!s &&
    s.version === 1 &&
    typeof s.city === 'string' &&
    Number.isInteger(s.day) &&
    s.day >= 1 &&
    s.day <= 30 &&
    Number.isInteger(s.hour) &&
    s.hour >= 0 &&
    s.hour < 24 &&
    (s.decision === null || DECISION_IDS.includes(s.decision)) &&
    Number.isInteger(s.decidedDay)
  );
};

/** Returns null when nothing valid is stored or storage is unavailable. */
export function loadDemo(): DemoSave | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return isSave(value) ? value : null;
  } catch {
    return null;
  }
}
