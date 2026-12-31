/**
 * What the visitor has told residents about themselves. Each timeline keeps its own, each resident
 * knows only what was said to them, and all of it stays in the save on this computer.
 */
import type { PersonId } from '../../data/people';

export const FACT_KEYS = [
  'name',
  'like',
  'dislike',
  'job',
  'city',
  'birthday',
  'note',
  'mood',
] as const;
export type FactKey = (typeof FACT_KEYS)[number];
export type Fact = {
  minute: number;
  who: PersonId;
  key: FactKey;
  value: string;
  /** Said to be no longer so. */
  gone?: boolean;
};

/** There is one name, one job and so on; likes, dislikes and notes add up. */
const MANY: ReadonlySet<FactKey> = new Set(['like', 'dislike', 'note']);
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** What holds at a minute, later words correcting earlier ones. */
export function known(facts: readonly Fact[] | undefined, who: PersonId, minute: number) {
  let out: Fact[] = [];
  for (const f of facts ?? []) {
    if (f.who !== who || f.minute > minute) continue;
    const other = f.key === 'like' ? 'dislike' : f.key === 'dislike' ? 'like' : null;
    out = out.filter(
      (x) =>
        !(x.key === f.key && (!MANY.has(f.key) || same(x.value, f.value))) &&
        !(x.key === other && same(x.value, f.value))
    );
    if (!f.gone) out.push(f);
  }
  return out;
}
export const valuesOf = (facts: Fact[], key: FactKey) =>
  facts.filter((f) => f.key === key).map((f) => f.value);
