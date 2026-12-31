/** The call button while voice calling is not yet offered: there to be seen, and saying why not. */
import { Phone } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { VOICE_SOON } from '../features';

/** How long the note stays after a tap, where there is no pointer to move away. */
const LINGER = 2600;

export default function SoonCall({ name, wide }: { name: string; wide?: boolean }) {
  const [shown, setShown] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const note = useRef<HTMLSpanElement>(null);
  // In the top layer, so that no panel or list cuts it off.
  useEffect(() => {
    const tip = note.current;
    if (!shown || !tip?.showPopover) return;
    tip.showPopover();
    const at = button.current!.getBoundingClientRect();
    const { width, height } = tip.getBoundingClientRect();
    const left = at.left + at.width / 2 - width / 2;
    const above = at.top - height - 8;
    tip.style.left = `${Math.max(8, Math.min(left, innerWidth - width - 8))}px`;
    tip.style.top = `${above < 8 ? at.bottom + 8 : above}px`;
    const timer = setTimeout(() => setShown(false), LINGER);
    return () => {
      clearTimeout(timer);
      if (tip.matches(':popover-open')) tip.hidePopover();
    };
  }, [shown]);
  return (
    <>
      <button
        ref={button}
        type="button"
        className={`cs-soon ${wide ? 'cs-btn cs-chat-open' : 'cs-icon'}`}
        // Not `disabled`, which would swallow the tap that asks why.
        aria-disabled="true"
        aria-label={`Call ${name}. ${VOICE_SOON}`}
        onClick={() => setShown(true)}
        onPointerEnter={(e) => e.pointerType === 'mouse' && setShown(true)}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setShown(false)}
        onFocus={(e) => e.currentTarget.matches(':focus-visible') && setShown(true)}
        onBlur={() => setShown(false)}
      >
        <Phone aria-hidden="true" />
        {wide && ' Call '}
        <em aria-hidden="true">{wide ? 'Coming Soon' : 'Soon'}</em>
      </button>
      <span ref={note} popover="manual" className="cs-soon-note" role="status">
        {shown && VOICE_SOON}
      </span>
    </>
  );
}
