/**
 * The residents' street in real 3D. Buttons laid over the canvas follow each
 * resident, so the scene works with a mouse, a finger and a keyboard alike.
 */
import { PerformanceMonitor } from '@react-three/drei';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { RESIDENTS, type ResidentId } from '../../data/residents';
import { releaseView } from '../../render3d/release';
import { OVERVIEW, createStreet, lightStreet } from '../../render3d/street';

export type ShowcaseProps = {
  /** Resident whose profile is open. */
  active: ResidentId | null;
  /** Resident last chosen, kept highlighted. */
  selected: ResidentId | null;
  onOpen: (id: ResidentId) => void;
};

type Overlay = RefObject<Array<HTMLButtonElement | null>>;
type SceneProps = ShowcaseProps & {
  markers: Overlay;
  hovered: ResidentId | null;
  setHovered: (id: ResidentId | null) => void;
  still: boolean;
};

function World({ active, selected, onOpen, markers, hovered, setHovered, still }: SceneProps) {
  const get = useThree((s) => s.get);
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const world = useMemo(() => createStreet(), []);

  useLayoutEffect(() => {
    const { scene, gl } = get();
    world.whenArrived(invalidate);
    const darken = lightStreet(scene, gl);
    return () => {
      releaseView(gl, scene);
      darken();
    };
  }, [get, world, invalidate]);
  useEffect(() => () => world.dispose(), [world]);
  // The residents' pictures are fetched at the first scroll, which leaves the first screen light.
  useEffect(() => {
    const onScroll = () => {
      if (scrollY < 8) return;
      removeEventListener('scroll', onScroll);
      world.invite();
    };
    addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => removeEventListener('scroll', onScroll);
  }, [world]);
  // Redraw once when something changes while the loop is resting.
  useEffect(() => invalidate(), [active, selected, hovered, still, size, invalidate]);

  useFrame((state, delta) =>
    world.tick({
      delta,
      still,
      camera: state.camera,
      width: state.size.width,
      height: state.size.height,
      active,
      selected,
      hovered,
      markers: markers.current,
    })
  );

  const pick = (id: ResidentId) => ({
    onClick: (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      onOpen(id);
    },
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      setHovered(id);
    },
    onPointerOut: () => setHovered(null),
  });

  return (
    <>
      <primitive object={world.town} />
      {world.people.map((p) => (
        <primitive key={p.id} object={p.holder} {...pick(p.id)} />
      ))}
      {world.traffic.map((v, i) => (
        <primitive key={i} object={v.mesh} />
      ))}
    </>
  );
}

export default function Showcase(props: ShowcaseProps) {
  const { onOpen, selected } = props;
  const root = useRef<HTMLDivElement>(null);
  const markers = useRef<Array<HTMLButtonElement | null>>([]);
  const [hovered, setHovered] = useState<ResidentId | null>(null);
  const [onScreen, setOnScreen] = useState(true);
  const [still, setStill] = useState(() => document.documentElement.dataset.motion === 'paused');
  const [dpr, setDpr] = useState(() => Math.min(window.devicePixelRatio || 1, 1.75));

  useEffect(() => {
    let inView = true;
    const sync = () => {
      setOnScreen(inView && !document.hidden);
      setStill(document.documentElement.dataset.motion === 'paused');
    };
    const io = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      sync();
    });
    io.observe(root.current!);
    const mo = new MutationObserver(sync);
    mo.observe(document.documentElement, { attributeFilter: ['data-motion'] });
    document.addEventListener('visibilitychange', sync);
    sync();
    return () => {
      io.disconnect();
      mo.disconnect();
      document.removeEventListener('visibilitychange', sync);
    };
  }, []);

  return (
    <div ref={root} className="showcase" data-state={!onScreen ? 'off' : still ? 'still' : 'live'}>
      <Canvas
        shadows="percentage"
        dpr={dpr}
        frameloop={!onScreen ? 'never' : still ? 'demand' : 'always'}
        camera={{ fov: 24, near: 1, far: 300, position: OVERVIEW.eye.toArray() }}
        gl={{ antialias: true, alpha: true }}
        aria-hidden="true"
      >
        <PerformanceMonitor onDecline={() => setDpr(1)} />
        <World
          {...props}
          markers={markers}
          hovered={hovered}
          setHovered={setHovered}
          still={still}
        />
      </Canvas>
      {RESIDENTS.map((r, i) => (
        <button
          key={r.id}
          ref={(el) => {
            markers.current[i] = el;
          }}
          type="button"
          className="marker marker--3d"
          data-selected={selected === r.id}
          data-hovered={hovered === r.id}
          onClick={() => onOpen(r.id)}
          onPointerEnter={() => setHovered(r.id)}
          onPointerLeave={() => setHovered(null)}
          onFocus={() => setHovered(r.id)}
          onBlur={() => setHovered(null)}
          aria-label={`${r.name}, ${r.occupation}. Open profile`}
        >
          <span className="marker__tip" aria-hidden="true">
            <b>{r.name}</b>
            {r.occupation}
          </span>
          <span className="marker__pin" aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}
