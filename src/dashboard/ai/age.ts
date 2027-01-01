/**
 * Whether the visitor has said they are 18 or older. The hosted model is asked nothing until they
 * have. Only the answer is kept, in this browser: no birth date, nothing about who they are, and it
 * is never sent anywhere. It is their own word, and is not checked.
 */
export type Age = 'adult' | 'under';

const KEY = 'chronoville:age';
const listeners = new Set<() => void>();
/** Kept for this visit when the browser will not store it. */
let unsaved: Age | null = null;

export function readAge(): Age | null {
  if (unsaved) return unsaved;
  try {
    const value = localStorage.getItem(KEY);
    return value === 'adult' || value === 'under' ? value : null;
  } catch {
    return null;
  }
}

export function setAge(age: Age) {
  try {
    localStorage.setItem(KEY, age);
    unsaved = null;
  } catch {
    unsaved = age;
  }
  listeners.forEach((l) => l());
}

export function onAge(listener: () => void) {
  listeners.add(listener);
  // Changed in another tab: that answer holds here too.
  const elsewhere = (e: StorageEvent) => {
    if (e.key === KEY || e.key === null) listener();
  };
  globalThis.addEventListener?.('storage', elsewhere);
  return () => {
    listeners.delete(listener);
    globalThis.removeEventListener?.('storage', elsewhere);
  };
}
