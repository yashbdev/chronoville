/** Saved worlds, kept in this browser with IndexedDB. Nothing leaves the device. */
import { loadDemo } from '../../utils/storage';
import { DAY, START } from './calendar';
import { Simulation, createWorld, relive, shareHistory, type World } from './simulation';

export type SaveInfo = { id: string; city: string; minute: number; savedAt: number };

const open = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('chronoville', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('worlds', { keyPath: 'id' });
      request.result.createObjectStore('index', { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

async function run<T>(
  mode: IDBTransactionMode,
  work: (worlds: IDBObjectStore, index: IDBObjectStore) => IDBRequest<T> | void
) {
  const db = await open();
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const tx = db.transaction(['worlds', 'index'], mode);
      const request = work(tx.objectStore('worlds'), tx.objectStore('index'));
      tx.oncomplete = () => resolve(request ? request.result : undefined);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function saveWorld(world: World) {
  world.savedAt = Date.now();
  const { id, city, minute, savedAt } = world;
  await run('readwrite', (worlds, index) => {
    worlds.put(world);
    index.put({ id, city, minute, savedAt } satisfies SaveInfo);
  });
}

/** What to tell the visitor when a save did not work. The previous save is untouched in every case. */
export function whyNotSaved(error: unknown) {
  const name = (error as { name?: unknown } | null)?.name;
  return name === 'QuotaExceededError'
    ? 'Could not save: this browser has no room left. Delete an older save in Settings, or export this city under Time.'
    : 'Could not save: this browser is blocking storage. You can still export this city under Time.';
}

const number = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
/** Ten years. A longer story than this is a damaged number, and living it again would take for ever. */
const LONGEST = 3650 * DAY;
const moment = (n: unknown) => number(n) && n >= 0 && n <= LONGEST;

/** The seed and every command: enough to live the whole story again, exactly as it was. */
function hasStory(w: World | null | undefined): w is World {
  return (
    w?.version === 1 &&
    typeof w.id === 'string' &&
    typeof w.city === 'string' &&
    number(w.seed) &&
    Array.isArray(w.timelines) &&
    w.timelines.length > 0 &&
    w.timelines.every(
      (t) =>
        typeof t?.id === 'string' &&
        moment(t.from) &&
        moment(t.head) &&
        Array.isArray(t.commands) &&
        t.commands.every((c) => moment(c?.minute))
    )
  );
}

/** Everything else a city needs to open as it was left. */
const isWhole = (w: World) =>
  moment(w.minute) &&
  w.timelines.some((t) => t.id === w.active) &&
  w.timelines.every(
    (t) =>
      Array.isArray(t.log) &&
      Array.isArray(t.snapshots) &&
      t.snapshots.length > 0 &&
      t.snapshots.every((s) => moment(s?.minute) && Array.isArray(s.state?.agents))
  );

/**
 * Makes a stored city ready to open. One whose snapshots or records are damaged is lived again from
 * its seed and commands and gets an id of its own, so the damaged original is never written over.
 * Gives null if not even that is left.
 */
export function restore(
  stored: World | null | undefined
): { world: World; rebuilt: boolean } | null {
  if (!hasStory(stored)) return null;
  if (isWhole(stored))
    try {
      const world = shareHistory(relive(stored));
      // Opening it is the test that counts.
      new Simulation(world);
      return { world, rebuilt: false };
    } catch {
      // Rebuilt below.
    }
  try {
    const world = relive({
      ...stored,
      rules: 0,
      active: stored.timelines.some((t) => t.id === stored.active)
        ? stored.active
        : stored.timelines[0].id,
      timelines: stored.timelines.map((t) => ({
        ...t,
        snapshots: Array.isArray(t.snapshots) ? t.snapshots.filter((s) => moment(s?.minute)) : [],
      })),
    });
    const { head } = world.timelines.find((t) => t.id === world.active)!;
    world.minute = moment(stored.minute) ? Math.min(stored.minute, head) : Math.max(START, head);
    world.id = `${stored.seed}-${Date.now().toString(36)}-r`;
    return { world: shareHistory(world), rebuilt: true };
  } catch {
    return null;
  }
}

/** Null if there is no such save, or nothing in it that could be opened. */
export const openSave = async (id: string) =>
  restore(await run<World>('readonly', (worlds) => worlds.get(id) as IDBRequest<World>));
export const loadWorld = async (id: string) => (await openSave(id))?.world ?? null;

/** Newest first. */
export async function listSaves(): Promise<SaveInfo[]> {
  const all = await run<SaveInfo[]>('readonly', (_, index) => index.getAll());
  return (all ?? [])
    .filter((s) => typeof s?.id === 'string' && number(s.minute))
    .sort((a, b) => b.savedAt - a.savedAt);
}

export const deleteWorld = (id: string) =>
  run('readwrite', (worlds, index) => {
    worlds.delete(id);
    index.delete(id);
  });

/** Rebuilds a save made by the earlier demo as a full simulation. */
export function worldFromDemo(): World | null {
  const demo = loadDemo();
  if (!demo) return null;
  const world = createWorld(
    demo.city,
    undefined,
    demo.decision ? { decision: demo.decision, day: demo.decidedDay, hour: 7 } : null
  );
  world.minute = (demo.day - 1) * DAY + demo.hour * 60;
  return world;
}

/** The ready-made demo: Day 10 in the afternoon, after a company has opened. */
export function demoWorld(): World {
  const world = createWorld('Chronoville', undefined, { decision: 'company', day: 5, hour: 9 });
  world.minute = 9 * DAY + 15 * 60 + 12;
  // As with a saved city: residents begin their own lives from where its history has got to, so
  // the nine days before it opens are the same every time they are shown.
  for (const t of world.timelines)
    t.since = { ...t.since, life: world.minute, phone: world.minute };
  return world;
}

export const start = (world: World) => new Simulation(world);
