/** Dashboard preferences, remembered on this device. */
export type Settings = {
  quality: 'auto' | 'high' | 'balanced' | 'low';
  motion: 'full' | 'reduced';
  autosave: boolean;
  /** Whether residents may ring the visitor. */
  calls: boolean;
  /** local: ask the model there is, on this computer or hosted. rules: ask none. */
  ai: 'local' | 'rules';
};
const ALLOWED: { [K in keyof Settings]: ReadonlyArray<Settings[K]> } = {
  quality: ['auto', 'high', 'balanced', 'low'],
  motion: ['full', 'reduced'],
  autosave: [true, false],
  calls: [true, false],
  ai: ['local', 'rules'],
};
const KEY = 'chronoville:dashboard-settings';

export function loadSettings(): Settings {
  const defaults: Settings = {
    quality: 'auto',
    motion: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'reduced' : 'full',
    autosave: true,
    calls: true,
    ai: 'local',
  };
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown> | null;
    // Only choices that exist: a damaged entry must not keep the city from opening.
    const known = Object.entries(ALLOWED).filter(([key, values]) =>
      (values as readonly unknown[]).includes(stored?.[key])
    );
    return { ...defaults, ...Object.fromEntries(known.map(([key]) => [key, stored![key]])) };
  } catch {
    return defaults;
  }
}

export function storeSettings(settings: Settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Private browsing: the choice simply lasts for this visit.
  }
}
