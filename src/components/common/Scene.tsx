import { useRef, type ReactNode } from 'react';
import { useOffscreen, useReveal } from '../../hooks/useScene';
import seamCloud from '../../assets/environment/clouds-front.webp';

type Props = {
  id: string;
  className?: string;
  /** Drifting cloud bank that blends this section into the one above. */
  seam?: boolean;
  children: ReactNode;
};

export default function Scene({ id, className = '', seam, children }: Props) {
  const ref = useRef<HTMLElement>(null);
  useReveal(ref);
  useOffscreen(ref);
  return (
    <section
      ref={ref}
      id={id}
      className={`scene ${className}`}
      aria-labelledby={`${id}-title`}
      tabIndex={-1}
    >
      {seam && (
        <div className="seam" aria-hidden="true">
          <div className="seam__track amb" style={{ backgroundImage: `url(${seamCloud})` }} />
        </div>
      )}
      <div className="scene__inner">{children}</div>
    </section>
  );
}
