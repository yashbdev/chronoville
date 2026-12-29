import { ChevronDown } from 'lucide-react';
import { useState, type KeyboardEvent } from 'react';
import { FAQ } from '../../data/faq';
import Heading from '../common/Heading';
import Scene from '../common/Scene';

export default function Faq() {
  const [open, setOpen] = useState<number | null>(null);
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const buttons = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('h3 button'));
    const i = buttons.indexOf(e.target as HTMLButtonElement);
    const next = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: buttons.length - 1 }[e.key];
    if (i < 0 || next === undefined) return;
    e.preventDefault();
    buttons[(next + buttons.length) % buttons.length].focus();
  };

  return (
    <Scene id="faq" className="faq" seam>
      <Heading id="faq" title="Curious About Chronoville?" />
      <div className="accordion" onKeyDown={onKey} data-reveal>
        {FAQ.map(([q, a], i) => (
          <div key={q} className="accordion__item" data-open={open === i}>
            <h3>
              <button
                type="button"
                id={`faq-q${i}`}
                aria-expanded={open === i}
                aria-controls={`faq-a${i}`}
                onClick={() => setOpen(open === i ? null : i)}
              >
                {q}
                <ChevronDown aria-hidden="true" />
              </button>
            </h3>
            <div
              id={`faq-a${i}`}
              role="region"
              aria-labelledby={`faq-q${i}`}
              className="accordion__answer"
            >
              <div>
                <p>{a}</p>
              </div>
            </div>
          </div>
        ))}
      </div>
    </Scene>
  );
}
