import { useEffect, useRef, type ReactNode } from 'react';

type Props = {
  label: string;
  className?: string;
  onClose: () => void;
  /** What a click outside does, when that should not simply close it. */
  onBackdrop?: () => void;
  children: ReactNode;
};

/** Native modal dialog: focus trapping, Escape and focus return come from the browser. */
export default function Dialog({
  label,
  className = '',
  onClose,
  onBackdrop = onClose,
  children,
}: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    const opener = document.activeElement as HTMLElement | null;
    if (!el.open) el.showModal();
    return () => {
      el.close();
      opener?.focus({ preventScroll: true });
    };
  }, []);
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
