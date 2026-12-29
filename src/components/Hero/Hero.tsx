import { gsap } from 'gsap';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { createHeroIntro } from '../../animations/heroTimeline';
import { createParallax } from '../../animations/parallax';
import { siteConfig } from '../../config/site';
import { useMotion } from '../../hooks/useMotion';
import { useOffscreen } from '../../hooks/useScene';
import { useStageLayout } from '../../hooks/useStageLayout';
import CityScene from '../CityScene/CityScene';
import Navbar from '../Navbar/Navbar';
import EnterWorldButton from './EnterWorldButton';
import ScrollIndicator from './ScrollIndicator';
import Wordmark from './Wordmark';
import '../../styles/hero.css';

/** Maximum time the intro waits for critical layers to decode. */
const MAX_ASSET_WAIT = 1200;

export default function Hero() {
  const heroRef = useRef<HTMLElement>(null);
  const { reduced } = useMotion();

  useStageLayout(heroRef);
  useOffscreen(heroRef);

  // Cinematic entrance, started once the critical environment layers decode.
  useLayoutEffect(() => {
    const root = heroRef.current;
    if (!root) return;
    const intro = createHeroIntro(root, { reduced });
    let cancelled = false;
    const images = Array.from(root.querySelectorAll<HTMLImageElement>('img[data-critical]'));
    Promise.race([
      Promise.all(images.map((img) => img.decode().catch(() => undefined))),
      new Promise((resolve) => setTimeout(resolve, MAX_ASSET_WAIT)),
    ]).then(() => {
      if (!cancelled) intro.play();
    });
    return () => {
      cancelled = true;
      intro.revert();
    };
    // The intro is a one-time entrance; motion preference changes later only affect ambient motion.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Pointer parallax for mouse users.
  useEffect(() => {
    const root = heroRef.current;
    if (!root || reduced || !window.matchMedia('(pointer: fine)').matches) return;
    const parallax = createParallax(root, { intensity: root.clientWidth < 768 ? 0.4 : 1 });
    return () => parallax.destroy();
  }, [reduced]);

  // Pause GSAP while the tab is hidden.
  useEffect(() => {
    const onVisibility = () =>
      document.hidden ? gsap.globalTimeline.pause() : gsap.globalTimeline.resume();
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  return (
    <section ref={heroRef} id="top" className="hero" aria-labelledby="hero-title">
      <CityScene />

      <h1 id="hero-title" className="hero-title" data-depth="4">
        <span className="hero-welcome" data-anim="welcome">
          Welcome to
        </span>
        <span className="sr-only"> {siteConfig.name}</span>
        <Wordmark className="hero-wordmark" />
      </h1>

      <div className="hero-vignette" aria-hidden="true" />

      <Navbar />

      <p className="hero-tagline">
        {siteConfig.tagline.map((line) => (
          <span key={line} className="block" data-anim="tagline">
            {line}
          </span>
        ))}
      </p>

      <div className="hero-cta" data-anim="cta">
        <EnterWorldButton />
      </div>

      <ScrollIndicator />
    </section>
  );
}
