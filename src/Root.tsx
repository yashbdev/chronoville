/** Chooses between the homepage, the simulation and the 3D prototype from the address hash. */
import {
  Component,
  Suspense,
  lazy,
  useLayoutEffect,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import App from '@/App';
import Gate from '@/components/Gate/Gate';
import { loadDashboard, prepareSimulation } from '@/dashboard/prepare';
import { SIMULATION_HASH, dropGate, raiseGate } from '@/utils/enterSimulation';
import { note } from '@/utils/report';

// Loaded on demand, so the homepage does not wait for either 3D city.
const Dashboard = lazy(loadDashboard);
// An early prototype, kept for the dev server only: a published site has neither its address nor its files.
const CityPreview = import.meta.env.DEV ? lazy(() => import('@/city3d/CityPreview')) : App;

const subscribe = (onChange: () => void) => {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
};
const route = () => {
  const { hash } = window.location;
  if (hash.startsWith(SIMULATION_HASH)) return 'simulation';
  return import.meta.env.DEV && hash.startsWith('#/city-preview') ? 'preview' : 'home';
};

/** If a city cannot be downloaded or drawn, say so and offer a way on. */
class Boundary extends Component<{ children: ReactNode }, { error: string | null }> {
  override state: { error: string | null } = { error: null };
  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
  override componentDidCatch(error: unknown) {
    note('page failed', error);
    dropGate();
  }
  override render() {
    if (this.state.error === null) return this.props.children;
    return (
      <main className="grid min-h-svh place-content-center gap-5 p-6 text-center">
        <h1 className="text-2xl font-bold">The city could not be opened</h1>
        <p>Check your connection, then try again. Anything you saved is still on this device.</p>
        <p className="text-sm opacity-70">{this.state.error}</p>
        <p className="flex justify-center gap-3">
          <button type="button" className="pill" onClick={() => location.reload()}>
            Try again
          </button>
          <a className="pill pill--ghost" href="#top">
            Homepage
          </a>
        </p>
      </main>
    );
  }
}

export default function Root() {
  const page = useSyncExternalStore(subscribe, route);

  // The sky covers the simulation while it loads, and goes if the visitor turns back.
  useLayoutEffect(() => {
    if (page === 'simulation') {
      raiseGate();
      prepareSimulation();
    } else dropGate();
  }, [page]);

  return (
    <>
      <Boundary key={page}>
        {page === 'home' ? (
          <App />
        ) : (
          <Suspense
            fallback={
              page === 'preview' ? (
                <p style={{ padding: 24 }}>Loading the 3D city…</p>
              ) : (
                <div className="gate-sky" />
              )
            }
          >
            {page === 'simulation' ? <Dashboard /> : <CityPreview />}
          </Suspense>
        )}
      </Boundary>
      <Gate />
    </>
  );
}
