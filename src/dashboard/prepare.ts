/** Fetches the simulation in parts, so that the first choices never wait for the 3D city. */

/**
 * For React's lazy(): code that has already arrived is handed over on the spot. If React has to wait
 * for it even for an instant, it leaves the page empty for a further 300 ms.
 */
function ahead<T>(load: () => Promise<T>) {
  let here: T | undefined;
  return () =>
    (here
      ? { then: (take: (code: T) => void) => take(here!) }
      : load().then((code) => (here = code))) as Promise<T>;
}

export const loadDashboard = ahead(() => import('./Dashboard'));

/** The city could not be downloaded, which is not the same as being unable to draw it. */
export class LoadError extends Error {}

export const loadCity = ahead(() =>
  import('./city/CityView').catch((error: unknown) => {
    throw new LoadError(error instanceof Error ? error.message : String(error));
  })
);

/**
 * Called when a visitor reaches for Enter World, and again when they press it. Whatever fails here
 * is asked for again, and reported, by the page that needs it.
 */
export async function prepareSimulation() {
  try {
    await Promise.all([loadDashboard(), loadCity()]);
    const [assets, figures] = await Promise.all([
      import('./city/assets'),
      import('./city/figures'),
    ]);
    await Promise.all([assets.loadAssets(), figures.loadFigures()]);
  } catch {
    // Reported by whoever shows it.
  }
}
