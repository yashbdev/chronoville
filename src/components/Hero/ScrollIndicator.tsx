import { ArrowDown } from 'lucide-react';
import { scrollToId } from '../../sim/ui';

/** Minimal animated cue that the story continues below. */
export default function ScrollIndicator() {
  return (
    <div className="scroll-cue" data-anim="scroll">
      <button
        type="button"
        className="scroll-cue__arrow"
        aria-label="Scroll to the next section"
        onClick={() => scrollToId('citizens')}
      >
        <ArrowDown aria-hidden="true" strokeWidth={2} />
      </button>
    </div>
  );
}
