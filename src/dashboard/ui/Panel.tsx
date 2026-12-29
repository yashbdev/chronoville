import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import Glass from './Glass';

/** The glass panel that a tool on the left opens. */
export default function Panel({
  title,
  note,
  onClose,
  children,
}: {
  title: string;
  note?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Glass as="section" className="cs-panel" aria-label={title}>
      <header>
        <div>
          <h2>{title}</h2>
          {note && <p>{note}</p>}
        </div>
        <button
          type="button"
          className="cs-icon"
          onClick={onClose}
          aria-label={`Close ${title.toLowerCase()}`}
        >
          <X aria-hidden="true" />
        </button>
      </header>
      <div className="cs-scroll">{children}</div>
    </Glass>
  );
}
