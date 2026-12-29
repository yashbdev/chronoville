import { useEffect, useState, type RefObject } from 'react';
import { hasWebGL } from '../render3d/support';

export type Stills = typeof import('../render3d/stills');

/** three.js and the scene code are fetched once, the first time a picture is needed. */
const load = () => import('../render3d/stills');

/**
 * Resolves to the URL of a rendered picture once the element is near the
 * screen. `failed` means 3D is unavailable and the drawn art should be used.
 */
export function useRender(
  ref: RefObject<Element | null>,
  key: string,
  make: (stills: Stills) => string | Promise<string>
) {
  const [result, setResult] = useState<{ key: string; url: string } | null>(null);
  const [failed, setFailed] = useState(() => !hasWebGL());

  useEffect(() => {
    const el = ref.current;
    if (!el || failed || !key) return;
    let alive = true;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        io.disconnect();
        load()
          .then(async (stills) => {
            const url = await make(stills);
            if (alive) setResult({ key, url });
          })
          .catch(() => alive && setFailed(true));
      },
      { rootMargin: '700px' }
    );
    io.observe(el);
    return () => {
      alive = false;
      io.disconnect();
    };
    // `key` identifies everything `make` depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, failed]);

  // The previous picture stays up while the next one renders.
  return { url: key ? result?.url : undefined, ready: result?.key === key, failed };
}
