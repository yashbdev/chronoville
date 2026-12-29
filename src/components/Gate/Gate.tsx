import { useSyncExternalStore } from 'react';
import { readGate, watchGate } from '../../utils/enterSimulation';
import ChronovilleLogo from '../Logo/ChronovilleLogo';
import '../../styles/gate.css';

/** The sky between the homepage and the city. Plain elements and CSS, so it needs nothing loaded. */
export default function Gate() {
  const { state, still } = useSyncExternalStore(watchGate, readGate);
  const busy = state === 'busy';
  return (
    <>
      {/* Always on the page, so that a screen reader notices when it starts to speak. */}
      <p className="sr-only" role="status">
        {busy ? 'Entering Chronoville…' : ''}
      </p>
      {state !== 'off' && (
        <div className="gate" data-state={state} data-still={still} aria-hidden="true">
          <i className="gate__cloud" />
          <i className="gate__cloud" />
          <i className="gate__cloud" />
          <div className="gate__sign">
            <span className="gate__mark">
              <i className="gate__arc" />
              {/* Turns as one, eyes and all, for as long as there is something to wait for. */}
              <span className="gate__logo">
                <ChronovilleLogo />
                {/* Eyes of their own, so that a blink stays smooth while the page is at work. */}
                <i className="gate__eye" />
                <i className="gate__eye" />
              </span>
            </span>
            <p>Entering Chronoville…</p>
          </div>
        </div>
      )}
    </>
  );
}
