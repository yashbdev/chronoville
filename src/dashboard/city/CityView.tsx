/** The 3D city inside the dashboard. Simulation time only moves while this is drawing. */
import { OrbitControls } from '@react-three/drei';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { releaseView } from '../../render3d/release';
import {
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type ComponentRef,
  type Ref,
  type RefObject,
} from 'react';
import * as THREE from 'three';
import { PEOPLE, type PersonId } from '../../data/people';
import { PLACES, placeById, polar } from './map';
import type { Simulation } from '../sim/simulation';
import { loadAssets } from './assets';
import { loadFigures } from './figures';
import type { Settings } from '../settings';
import { createGovernor } from './governor';
import { EYE_LEVEL, MAX_DISTANCE, MIN_DISTANCE, createRig, inward, type Rig } from './rig';
import { createLabels } from './labels';
import { createScene, type CityScene, type Pick } from './scene';
import { inSteps } from '../steps';

export type CityApi = {
  home: () => void;
  zoom: (factor: number) => void;
  rotate: (radians: number) => void;
};

type Props = {
  ref: Ref<CityApi>;
  sim: Simulation;
  picked: Pick;
  following: boolean;
  /** Nobody has come in yet, so the camera may take its time to arrive. */
  arriving: boolean;
  settings: Settings;
  labels: RefObject<HTMLDivElement | null>;
  onPick: (p: Pick) => void;
  /** A speech bubble of a conversation was pressed. */
  onTalk: (id: string) => void;
  /** The visitor has taken hold of the view. */
  onSteer: () => void;
  /** The first full view of the city is on the screen. */
  onReady: () => void;
  /** It cannot be drawn, or no longer. */
  onLost: (why: unknown) => void;
};

type Parts = { city: CityScene; rig: Rig; labels: ReturnType<typeof createLabels> };
const setCursor = (cursor: string) => {
  document.body.style.cursor = cursor;
};
const angleOf = (degrees: number) => (degrees * Math.PI) / 180;

/** Of the people under the pointer, the one whose middle is nearest to it. */
function closest(e: ThreeEvent<MouseEvent>) {
  const people = e.eventObject.parent!.children;
  const at = new THREE.Vector3();
  let best = people.indexOf(e.eventObject);
  let least = Infinity;
  for (const { object } of e.intersections) {
    const i = people.indexOf(object);
    if (i < 0) continue;
    at.copy(object.position).project(e.camera);
    const gap = Math.hypot(at.x - e.pointer.x, at.y - e.pointer.y);
    if (gap < least) [best, least] = [i, gap];
  }
  return PEOPLE[best].id;
}

/** Steps the simulation and draws it. Kept outside the component: it runs every frame. */
function frame(
  parts: Parts,
  time: { ambient: number; fps: number; frames: number },
  sim: Simulation,
  picked: Pick,
  ambient: boolean,
  delta: number,
  camera: THREE.Camera,
  size: { width: number; height: number },
  gl: THREE.WebGLRenderer
) {
  const dt = Math.min(delta, 0.1);
  sim.tick(delta, performance.now());
  if (ambient) time.ambient += dt;
  time.fps += (1 / Math.max(delta, 0.001) - time.fps) * 0.05;
  parts.city.update(sim, picked, time.ambient, dt, camera);
  parts.rig.update(dt);
  camera.updateMatrixWorld();
  parts.labels.update(sim, parts.city, picked, camera, size.width, size.height);
  // Readings for performance checks: frame rate, draw calls and triangles of the last frame.
  if (time.frames++ % 30 === 0)
    Object.assign(gl.domElement.dataset, {
      fps: Math.round(time.fps),
      calls: gl.info.render.calls,
      triangles: gl.info.render.triangles,
      hidden: parts.rig.canSee() ? 0 : 1,
    });
}

/**
 * Where the middle of the open view is, as a shift from the middle of the screen:
 * above the timeline, and on phones below whatever panel covers the top.
 */
function openView(width: number, height: number) {
  const box = (selector: string) => {
    const el = document.querySelector<HTMLElement>(selector);
    return el && el.offsetHeight ? el.getBoundingClientRect() : null;
  };
  const sideways = height <= 560 && width > height;
  const narrow = width <= 800 && !sideways;
  let top = box('.cs-top')?.bottom ?? 0;
  if (narrow) for (const s of ['.cs-profile', '.cs-feed']) top = Math.max(top, box(s)?.bottom ?? 0);
  const bottom = box('.cs-time')?.top ?? height;
  const panel = sideways || !narrow ? box('.cs-right') : null;
  // A chat or call covers one side, or on a phone the lower part.
  const dock = box('.cs-dock');
  const beside = dock && dock.width < width * 0.75;
  const left = beside && !sideways ? (box('.cs-panel')?.right ?? 0) : 0;
  const floor = dock && !beside ? Math.min(bottom, dock.top) : bottom;
  return {
    x: beside
      ? width / 2 - (left + dock.left) / 2
      : sideways && panel
        ? (width - panel.left) / 2
        : 0,
    y: Math.max(-height * 0.3, Math.min(height * 0.3, height / 2 - (top + floor) / 2)),
  };
}

function frameSubject(
  camera: THREE.PerspectiveCamera,
  view: { x: number; y: number },
  goal: { x: number; y: number },
  delta: number,
  width: number,
  height: number
) {
  const k = 1 - Math.exp(-delta * 4);
  view.x += (goal.x - view.x) * k;
  view.y += (goal.y - view.y) * k;
  if (Math.abs(view.x) < 0.5 && Math.abs(view.y) < 0.5) {
    if (camera.view?.enabled) camera.clearViewOffset();
  } else camera.setViewOffset(width, height, view.x, view.y, width, height);
}

function City({
  ref,
  sim,
  picked,
  following,
  arriving,
  settings,
  labels,
  onPick,
  onTalk: openTalk,
  onSteer,
  onReady,
  onLost,
  onBuilt,
  small,
  strained,
}: Props & { small: boolean; strained: boolean; onBuilt: () => void }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const parts = useRef<Parts | null>(null);
  const time = useRef({ ambient: 0, fps: 60, frames: 0 });
  const hits = useRef<THREE.Group>(null);
  const reduced = settings.motion === 'reduced';
  /** Counts finished scenes, so that settings and selections made meanwhile are applied. */
  const [built, setBuilt] = useState(0);
  const onTalk = useRef(openTalk);
  const shadows = settings.quality !== 'low';
  const detail = settings.quality === 'high' && !small ? 2048 : 1024;
  /** What the running build should know when it gets there, however much later that is. */
  const latest = useRef({ shadows, detail, arriving, reduced });
  useEffect(() => {
    onTalk.current = openTalk;
    latest.current = { shadows, detail, arriving, reduced };
  });

  useEffect(() => {
    const stop = new AbortController();
    let made: Parts | null = null;
    const build = async () => {
      const [assets, figures] = await Promise.all([loadAssets(), loadFigures()]);
      const work = createScene(gl, scene, small, assets, figures);
      const city = await inSteps(work, stop.signal);
      if (!city) return;
      if (stop.signal.aborted) return city.dispose();
      const rig = createRig(camera, controls.current!, () => latest.current.reduced, city.blocked);
      made = { city, rig, labels: createLabels(labels.current!, (id) => onTalk.current(id)) };
      // Shaders depend on the shadows, so those are settled before any are made.
      city.setShadows(latest.current.shadows, latest.current.detail, 2);
      rig.arrive(latest.current.arriving);
      city.update(sim, null, 0, 0, camera);
      await inSteps(city.rehearse(camera), stop.signal);
      if (stop.signal.aborted) return;
      parts.current = made;
      setBuilt((n) => n + 1);
      onBuilt();
    };
    build().catch((error: unknown) => {
      console.error(error);
      if (!stop.signal.aborted) onLost(error);
    });
    return () => {
      stop.abort();
      parts.current = null;
      setCursor('');
      made?.labels.dispose();
      releaseView(gl, scene);
      made?.city.dispose();
    };
    // Built once; what may change meanwhile is read from `latest`, and applied by the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, scene, camera, small]);

  useEffect(() => {
    parts.current?.city.setShadows(shadows, detail, strained ? 4 : 2);
  }, [shadows, detail, strained, built]);

  // A new selection moves the camera; clearing it leaves the view alone.
  useEffect(() => {
    const p = parts.current;
    if (!p) return;
    if (picked?.kind !== 'resident') p.rig.watch(null);
    if (!picked) return;
    // Upright phones see a narrower slice, so the camera stands further back.
    const back = camera.aspect < 0.8 ? 1.55 : 1;
    if (picked.kind === 'resident') {
      const { id } = picked;
      const at = p.city.where(id, new THREE.Vector3());
      const outside = Math.hypot(at.x, at.z) > 17;
      p.rig.watch((out) => p.city.where(id, out));
      p.rig.focus(
        (out) => p.city.where(id, out).setY(EYE_LEVEL),
        19 * back,
        1.1,
        outside ? inward(at) : undefined
      );
    } else {
      const place = placeById(picked.id);
      const [x, z] = polar(place.angle, place.radius);
      const height = p.city.standing(place.id) || place.height;
      p.rig.focus(
        (out) => out.set(x, height * 0.42, z),
        (24 + height * 1.7) * back,
        1.2,
        // Stand on the square's side of a building, facing its front.
        place.radius > 1 ? angleOf(place.angle + 180) : undefined
      );
    }
  }, [picked, camera, built]);
  const size = useThree((s) => s.size);
  const view = useRef({ x: 0, y: 0 });
  /** Whom the camera has come close to for a chat or call. */
  const met = useRef<PersonId | null>(null);
  const goal = useRef({ x: 0, y: 0 });
  // Leaving the canvas, or choosing nothing, undoes the framing.
  useEffect(() => () => camera.clearViewOffset(), [size, camera]);
  useEffect(() => {
    parts.current?.rig.track(following);
  }, [following, picked, built]);

  useImperativeHandle(ref, () => ({
    home: () => parts.current?.rig.home(),
    zoom: (f) => parts.current?.rig.zoom(f),
    rotate: (r) => parts.current?.rig.rotate(r),
  }));

  const shown = useRef(false);
  useFrame((_, delta) => {
    if (!parts.current) return;
    // This frame is the first one worth seeing; it is on the screen by the next.
    if (!shown.current) requestAnimationFrame(onReady);
    shown.current = true;
    const { city: town, rig } = parts.current;
    const talkingTo = sim.chatting?.who ?? null;
    if (!talkingTo && met.current) {
      met.current = null;
      rig.part();
      if (picked?.kind === 'resident') rig.watch((out) => town.where(picked.id, out));
    } else if (talkingTo && talkingTo !== met.current && town.outdoors(talkingTo)) {
      // Someone indoors cannot be shown; the camera goes to them when they come out.
      met.current = talkingTo;
      rig.meet(
        (out) => town.where(talkingTo, out),
        () => town.facing(talkingTo),
        camera.aspect < 0.8 ? 12 : 9
      );
    }
    // Measured a few times a second: reading the page every frame would be wasteful.
    if (time.current.frames % 12 === 0)
      goal.current = picked || talkingTo ? openView(size.width, size.height) : { x: 0, y: 0 };
    frameSubject(camera, view.current, goal.current, delta, size.width, size.height);
    frame(parts.current, time.current, sim, picked, !reduced, delta, camera, size, gl);
    const { city } = parts.current;
    hits.current?.children.forEach((hit, i) => {
      const { id } = PEOPLE[i];
      city.where(id, hit.position).y = 1.4;
      hit.scale.setScalar(city.outdoors(id) ? 1 : 0.001);
    });
  });

  const over = {
    onPointerOver: () => setCursor('pointer'),
    onPointerOut: () => setCursor(''),
  };

  return (
    <>
      {/* Invisible, simple shapes to click on, so the detailed meshes are never ray-tested. */}
      <group ref={hits}>
        {PEOPLE.map((r) => (
          <mesh
            key={r.id}
            {...over}
            onClick={(e) => {
              if (e.delta > 6) return;
              e.stopPropagation();
              onPick({ kind: 'resident', id: closest(e) });
            }}
          >
            <capsuleGeometry args={[small ? 1.3 : 0.9, 1.5, 3, 8]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
          </mesh>
        ))}
      </group>
      {PLACES.filter((p) => p.id !== 'garden').map((p) => {
        const [x, z] = polar(p.angle, p.radius);
        return (
          <mesh
            key={p.id}
            position={[x, p.height / 2, z]}
            rotation-y={angleOf(p.angle)}
            {...over}
            onClick={(e) => {
              if (e.delta > 6) return;
              e.stopPropagation();
              onPick({ kind: 'place', id: p.id });
            }}
          >
            {p.id === 'plaza' ? (
              <cylinderGeometry args={[0.8, 5.4, p.height, 20]} />
            ) : (
              <boxGeometry args={[p.half[0] * 2, p.height, p.half[1] * 2]} />
            )}
            <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
          </mesh>
        );
      })}
      <OrbitControls
        ref={controls}
        makeDefault
        enableDamping={!reduced}
        dampingFactor={0.09}
        rotateSpeed={0.65}
        zoomSpeed={0.85}
        panSpeed={0.8}
        minDistance={MIN_DISTANCE}
        maxDistance={MAX_DISTANCE}
        minPolarAngle={0.2}
        maxPolarAngle={1.5}
        onStart={() => {
          parts.current?.rig.interrupt();
          onSteer();
        }}
      />
    </>
  );
}

const DPR = { auto: 1.45, high: 2, balanced: 1.25, low: 0.85 } as const;
/** How much of its sharpness each quality may give up, step by step, to keep the city moving. */
const STEPS = { auto: [1, 0.85, 0.72, 0.6, 0.55], high: [1, 0.92, 0.85, 0.78] } as const;

/** Watches the frame rate. Changing the size of the picture takes a frame, so it is done rarely. */
function Governor({ levels, onLevel }: { levels: number; onLevel: (level: number) => void }) {
  const governor = useRef<ReturnType<typeof createGovernor> | null>(null);
  useFrame((_, delta) => {
    governor.current ??= createGovernor(levels - 1);
    const level = governor.current.frame(delta);
    if (level !== null) onLevel(level);
  });
  return null;
}

export default function CityView(props: Props) {
  const { onLost } = props;
  const { quality } = props.settings;
  const [small] = useState(() => matchMedia('(max-width: 800px), (pointer: coarse)').matches);
  const limit = Math.min(devicePixelRatio || 1, small ? 1.5 : 2, DPR[quality]);
  const steps = quality === 'auto' || quality === 'high' ? STEPS[quality] : null;
  /** Which of those steps it is at, for the quality it was reached with. */
  const [reached, setReached] = useState({ quality, level: 0 });
  const level = reached.quality === quality ? reached.level : 0;
  const [visible, setVisible] = useState(!document.hidden);
  const here = useRef(false);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);
  /** Nothing is drawn until there is a whole city to draw. */
  const [built, setBuilt] = useState(false);
  /** Frame rates are only judged once the rush of arriving is over. */
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (!built) return;
    const t = setTimeout(() => setSettled(true), 2500);
    return () => clearTimeout(t);
  }, [built]);

  useEffect(() => {
    const onChange = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, []);

  return (
    <Canvas
      shadows={{ type: THREE.PCFShadowMap }}
      dpr={Math.max(Math.min(limit, 0.8), limit * (steps?.[level] ?? 1))}
      frameloop={visible && built ? 'always' : 'never'}
      camera={{ fov: 39, near: 0.5, far: 1100, position: [-40, 60, 110] }}
      gl={{
        antialias: true,
        // The sky fills every pixel, so the page behind need not be mixed in.
        alpha: false,
        powerPreference: 'high-performance',
        toneMapping: THREE.NeutralToneMapping,
      }}
      onCreated={({ gl }) => {
        gl.localClippingEnabled = true;
        // Asking about errors makes the page wait for every shader in turn.
        gl.debug.checkShaderErrors = false;
        // React Three Fiber gives the context up on leaving, which is no loss to anybody.
        const lose = () => here.current && onLost('graphics context lost');
        gl.domElement.addEventListener('webglcontextlost', lose, { once: true });
      }}
      onPointerMissed={(e) => e.type === 'click' && props.onPick(null)}
    >
      {steps && settled && (
        <Governor
          key={quality}
          levels={steps.length}
          onLevel={(level) => setReached({ quality, level })}
        />
      )}
      <City
        {...props}
        small={small}
        onBuilt={() => setBuilt(true)}
        // The very last resort of Auto is to draw the shadows less often. Switching them off would
        // make every shader anew, which stops the picture just when the computer is busiest.
        strained={quality === 'auto' && level === STEPS.auto.length - 1}
      />
    </Canvas>
  );
}
