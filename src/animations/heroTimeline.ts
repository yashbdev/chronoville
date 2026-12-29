import { gsap } from 'gsap';

const INTRO_KEY = 'chronoville:intro-played';

/**
 * Cinematic entrance (~2.3s). Content is in the DOM from the start; this only
 * animates it into place. Return visits in the same session get a short fade
 * instead of the full sequence.
 */
export function createHeroIntro(root: HTMLElement, { reduced }: { reduced: boolean }) {
  const q = gsap.utils.selector(root);
  const ctx = gsap.context(() => {}, root);

  if (reduced) return { play: () => {}, revert: () => ctx.revert() };

  let played = false;
  try {
    played = sessionStorage.getItem(INTRO_KEY) === '1';
  } catch {
    /* storage unavailable */
  }

  let tl: gsap.core.Timeline;

  ctx.add(() => {
    tl = gsap.timeline({ paused: true, defaults: { ease: 'power3.out' } });

    if (played) {
      // Returning in the same session: a short settle instead of the full intro.
      tl.from(q('.layer-inner'), { opacity: 0, duration: 0.6, stagger: 0.04 }).from(
        q(
          '[data-anim="nav"], [data-anim="welcome"], [data-anim="tagline"], [data-anim="cta"], [data-anim="scroll"]'
        ),
        { opacity: 0, y: 8, duration: 0.5, stagger: 0.04 },
        0.15
      );
      return;
    }

    // 0.0 - 0.6: sky and light arrive, the camera starts a slow settle.
    tl.fromTo(
      q('[data-anim="veil"]'),
      { opacity: 1 },
      { opacity: 0, duration: 0.7, ease: 'power2.out' },
      0
    )
      .from(q('[data-anim="plate"]'), { scale: 1.08, duration: 2.8, ease: 'power3.out' }, 0)
      // 0.2 - 1.6: clouds part, mountains appear through the haze.
      .from(
        q('[data-anim="curtain-left"]'),
        { xPercent: 42, duration: 1.9, ease: 'power3.inOut' },
        0.15
      )
      .from(
        q('[data-anim="curtain-right"]'),
        { xPercent: -42, duration: 1.9, ease: 'power3.inOut' },
        0.15
      )
      .from(q('[data-anim="clouds-back"]'), { opacity: 0, duration: 1.2 }, 0.2)
      // 0.4 - 1.3: wordmark rises out of its mask, letter by letter.
      .from(q('.wm-glyph'), { y: 190, duration: 1.0, ease: 'expo.out', stagger: 0.045 }, 0.4)
      // 0.7 - 1.8: the city lifts out of the clouds, foreground adds depth.
      .from(
        q('[data-anim="city"]'),
        { yPercent: 7, opacity: 0, duration: 1.3, ease: 'power3.out' },
        0.7
      )
      .from(q('[data-anim="clouds-front"]'), { opacity: 0, duration: 1.1 }, 0.8)
      .from(q('[data-anim="foreground"]'), { yPercent: 9, duration: 1.4, ease: 'power3.out' }, 0.55)
      .from(q('[data-anim="ambient"]'), { opacity: 0, duration: 1 }, 1.3)
      // 1.2 - 2.0: navigation and the welcome line.
      .from(q('[data-anim="nav"]'), { opacity: 0, y: -14, duration: 0.8, stagger: 0.06 }, 1.2)
      .from(q('[data-anim="welcome"]'), { opacity: 0, y: 14, duration: 0.8 }, 1.3)
      // 1.5 - 2.3: tagline, CTA and scroll cue.
      .from(q('[data-anim="tagline"]'), { opacity: 0, y: 26, duration: 0.85, stagger: 0.09 }, 1.5)
      .from(q('[data-anim="cta"]'), { opacity: 0, y: 20, scale: 0.96, duration: 0.8 }, 1.6)
      .from(q('[data-anim="scroll"]'), { opacity: 0, y: -8, duration: 0.7 }, 1.75);
  });

  return {
    play() {
      tl.play();
      try {
        sessionStorage.setItem(INTRO_KEY, '1');
      } catch {
        /* storage unavailable */
      }
    },
    revert: () => ctx.revert(),
  };
}
