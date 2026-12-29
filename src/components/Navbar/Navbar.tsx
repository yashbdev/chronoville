import { ArrowUpRight, Menu, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { siteConfig } from '../../config/site';
import ChronovilleLogo from '../Logo/ChronovilleLogo';
import MotionToggle from './MotionToggle';

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    const onPointer = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!menuRef.current?.contains(t) && !buttonRef.current?.contains(t)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    menuRef.current?.querySelector<HTMLElement>('a')?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [open]);

  return (
    <header className="hero-nav">
      <a
        href="#top"
        className="hero-logo-link"
        data-anim="nav"
        aria-label={`${siteConfig.name} home`}
      >
        <ChronovilleLogo className="hero-logo" />
      </a>

      <nav aria-label="Primary" className="hero-nav__links">
        <span data-anim="nav">
          <MotionToggle />
        </span>
        {siteConfig.nav.map((link) => (
          // The intro animates this wrapper: the link's own opacity transition would stall it.
          <span key={link.label} className="flex" data-anim="nav">
            <a href={link.href} className="nav-link">
              {link.label}
            </a>
          </span>
        ))}
        <a href={siteConfig.navCta.href} className="launch-btn" data-anim="nav">
          <span>{siteConfig.navCta.label}</span>
          <ArrowUpRight aria-hidden="true" className="launch-btn__icon" strokeWidth={2.4} />
        </a>
      </nav>

      <div className="hero-nav__compact" data-anim="nav">
        <MotionToggle />
        <button
          ref={buttonRef}
          type="button"
          className="menu-btn"
          aria-expanded={open}
          aria-controls="mobile-menu"
          aria-label={open ? 'Close menu' : 'Open menu'}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
        </button>
      </div>

      <div ref={menuRef} id="mobile-menu" className="mobile-menu" data-open={open} hidden={!open}>
        {siteConfig.nav.map((link) => (
          <a
            key={link.label}
            href={link.href}
            className="mobile-menu__link"
            onClick={() => setOpen(false)}
          >
            {link.label}
          </a>
        ))}
        <a
          href={siteConfig.navCta.href}
          className="launch-btn mobile-menu__launch"
          onClick={() => setOpen(false)}
        >
          <span>{siteConfig.navCta.label}</span>
          <ArrowUpRight aria-hidden="true" className="launch-btn__icon" strokeWidth={2.4} />
        </a>
      </div>
    </header>
  );
}
