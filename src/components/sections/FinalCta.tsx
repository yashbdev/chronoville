import { ArrowUpRight } from 'lucide-react';
import { entrance } from '../../utils/enterSimulation';
import ArtCity from '../art/ArtCity';
import Heading from '../common/Heading';
import Scene from '../common/Scene';

export default function FinalCta() {
  return (
    <Scene id="start" className="final">
      <div className="final__frame">
        <ArtCity variant="night" />
        <div className="final__content">
          <Heading
            id="start"
            title="Your World Awaits."
            sub="Every decision creates a new future."
          />
          <div className="actions" data-reveal>
            <button type="button" className="pill pill--big" {...entrance}>
              Start Simulation <ArrowUpRight aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </Scene>
  );
}
