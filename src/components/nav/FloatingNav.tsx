import { ArrowUpRight, Menu, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { siteConfig } from '../../config/site';
import ChronovilleLogo from '../Logo/ChronovilleLogo';
import MotionToggle from '../Navbar/MotionToggle';

const LINKS = [
  ['citizens', 'Explore'],
  ['decisions', 'Decisions'],
  ['time-travel', 'Time Travel'],
  ['compare', 'Compare'],
  ['features', 'Features'],
  ['about', 'About'],
  ['faq', 'FAQ'],
] as const;

/** Page order of the sections the bar can highlight; How It Works is the pill button. */
const CTA_ID = siteConfig.navCta.href.slice(1);
const SECTIONS = [
  'citizens',
  'decisions',
  'time-travel',
  'compare',
  CTA_ID,
  'features',
  'about',
  'faq',
  'start',
];

/** Compact bar that takes over once the hero (and its own navigation) has scrolled away. */
export default function FloatingNav() {
  const [shown, setShown] = useState(false);
  const [active, setActive] = useState('');
  const [open, setOpen] = useState(false);
  const header = useRef<HTMLElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const update = () => {
      const past = window.scrollY > window.innerHeight * 0.72;
      setShown(past);
      if (!past) setOpen(false);
      let current = '';
      for (const id of SECTIONS) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= window.innerHeight * 0.4) current = id;
      }
      setActive(current);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      menuButton.current?.focus();
    };
    const onPointer = (e: PointerEvent) => {
      if (!header.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [open]);

  const links = LINKS.map(([id, label]) => (
    <a
      key={id}
      href={`#${id}`}
      aria-current={active === id ? 'location' : undefined}
      onClick={() => setOpen(false)}
    >
      {label}
    </a>
  ));

  const cta = (className: string) => (
    <a
      href={siteConfig.navCta.href}
      className={className}
      aria-current={active === CTA_ID ? 'location' : undefined}
      onClick={() => setOpen(false)}
    >
      {siteConfig.navCta.label} <ArrowUpRight aria-hidden="true" />
    </a>
  );

  return (
    <header ref={header} className="floatnav" data-shown={shown} inert={!shown}>
      <div className="floatnav__bar">
        <a href="#top" className="floatnav__logo" aria-label={`${siteConfig.name} home`}>
          <ChronovilleLogo />
        </a>
        <nav aria-label="Sections" className="floatnav__links">
          {links}
        </nav>
        <MotionToggle />
        {cta('pill pill--small')}
        <button
          ref={menuButton}
          type="button"
          className="icon-btn floatnav__menu"
          aria-expanded={open}
          aria-controls="floatnav-menu"
          aria-label={open ? 'Close menu' : 'Open menu'}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
        </button>
      </div>
      <nav id="floatnav-menu" aria-label="Sections menu" className="floatnav__drop" hidden={!open}>
        {links}
        {cta('pill')}
      </nav>
    </header>
  );
}
