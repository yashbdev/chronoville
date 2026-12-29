/**
 * How many answers are given a day: in all, and to one visitor. One object counts for every visitor,
 * so two requests at the same moment cannot both take the last answer.
 *
 * A visitor is known only by a fingerprint of their address, made with a random salt that changes
 * every day. Neither the address nor anything they wrote is stored.
 */
export type Limits = { total: number; each: number; perMinute: number };
export type Verdict = 'ok' | 'quota' | 'yours' | 'slow';
export type Book = { day: string; salt: string; total: number; each: Record<string, number> };

export const dayOf = (now: number) => new Date(now).toISOString().slice(0, 10);

/** Counts start again at midnight UTC, like the free allowance itself. */
export const today = (book: Book | undefined, now: number): Book =>
  book?.day === dayOf(now)
    ? book
    : { day: dayOf(now), salt: crypto.randomUUID(), total: 0, each: {} };

export async function fingerprint(salt: string, address: string) {
  const bytes = new TextEncoder().encode(`${salt} ${address}`);
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(hash.slice(0, 12), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Whether this visitor may have one more answer. If so, it is written down at once. */
export function take(
  book: Book,
  who: string,
  limits: Limits,
  recent: number[],
  now: number
): Verdict {
  if (book.total >= limits.total) return 'quota';
  if ((book.each[who] ?? 0) >= limits.each) return 'yours';
  if (recent.filter((t) => now - t < 60_000).length >= limits.perMinute) return 'slow';
  book.total += 1;
  book.each[who] = (book.each[who] ?? 0) + 1;
  recent.push(now);
  if (recent.length > limits.perMinute) recent.shift();
  return 'ok';
}

type Storage = {
  get<T>(key: string): Promise<T | undefined>;
  put(key: string, value: unknown): Promise<void>;
};
type State = { storage: Storage; blockConcurrencyWhile<T>(work: () => Promise<T>): Promise<T> };

export class Quota {
  private state: State;
  private recent = new Map<string, number[]>();
  constructor(state: State) {
    this.state = state;
  }

  async fetch(request: Request): Promise<Response> {
    const {
      do: what,
      address,
      limits,
    } = (await request.json()) as {
      do: 'look' | 'take' | 'spent';
      address: string;
      limits: Limits;
    };
    // Reading, counting and writing happen as one step.
    const verdict = await this.state.blockConcurrencyWhile(async (): Promise<Verdict> => {
      const now = Date.now();
      const before = await this.state.storage.get<Book>('book');
      const book = today(before, now);
      if (before?.day !== book.day) this.recent.clear();
      const who = await fingerprint(book.salt, address);
      let verdict: Verdict;
      if (what === 'look') {
        if (book.total >= limits.total) return 'quota';
        return (book.each[who] ?? 0) >= limits.each ? 'yours' : 'ok';
      }
      if (what === 'spent') {
        // The provider says that the day's allowance is gone, whatever has been counted here.
        book.total = Math.max(book.total, limits.total);
        verdict = 'quota';
      } else {
        const recent = this.recent.get(who) ?? [];
        this.recent.set(who, recent);
        verdict = take(book, who, limits, recent, now);
      }
      await this.state.storage.put('book', book);
      return verdict;
    });
    return Response.json({ verdict });
  }
}
