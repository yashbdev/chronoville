import { useEffect, useRef, type ReactNode } from 'react';

type Props = {
  label: string;
  className?: string;
  onClose: () => void;
  /** What a click outside does, when that should not simply close it. */
  onBackdrop?: () => void;
  /** A panel at the side that leaves the rest of the page in use, rather than a modal. */
  docked?: boolean;
  children: ReactNode;
};

/** Native modal dialog: focus trapping, Escape and focus return come from the browser. */
export default function Dialog({
  label,
  className = '',
  onClose,
  onBackdrop = onClose,
  docked = false,
  children,
}: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    const opener = document.activeElement as HTMLElement | null;
    if (!el.open) {
      if (docked) el.show();
      else el.showModal();
    }
    return () => {
      el.close();
      opener?.focus({ preventScroll: true });
    };
  }, [docked]);
  // Only a modal one is given Escape by the browser; a panel listens wherever the focus is.
  useEffect(() => {
    if (!docked) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('dialog:modal'))
        return;
      e.preventDefault();
      onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [docked, onClose]);
  return (
    <dialog
      ref={ref}
      className={`dialog ${className}`}
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === e.currentTarget && onBackdrop()}
    >
      {children}
    </dialog>
  );
}
