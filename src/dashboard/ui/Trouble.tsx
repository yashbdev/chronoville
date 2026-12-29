/** What the visitor is told, and can do, when the 3D city is late or cannot be shown. */
import { useEffect, useState } from 'react';

/** As long as the sky may cover the page. */
const LATE = 15_000;

export function NoCity({ onRetry }: { onRetry?: () => void }) {
  return (
    <div className="cs-flat-note" role="status">
      <p>
        {onRetry ? 'The 3D city stopped' : '3D graphics are not available here'}, so this is the
        painted city. The simulation still runs.
      </p>
      {onRetry && (
        <button type="button" className="cs-btn" onClick={onRetry}>
          Try 3D again
        </button>
      )}
    </div>
  );
}

/** Time only passes while the city is drawn, so a city that never comes needs a way round it. */
export function SlowCity({ onReload, onWithout }: { onReload: () => void; onWithout: () => void }) {
  const [late, setLate] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setLate(true), LATE);
    return () => clearTimeout(t);
  }, []);
  if (!late) return null;
  return (
    <div className="cs-notice cs-late glass" role="alert">
      <p>The 3D city is taking longer than usual.</p>
      <div className="cs-row">
        <button type="button" className="cs-btn" onClick={onReload}>
          Load again
        </button>
        <button type="button" className="cs-btn cs-btn--main" onClick={onWithout}>
          Go on without 3D
        </button>
      </div>
    </div>
  );
}
