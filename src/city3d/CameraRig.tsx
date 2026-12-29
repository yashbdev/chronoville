import { OrbitControls } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { gsap } from 'gsap';
import {
  useEffect,
  useImperativeHandle,
  useRef,
  type ComponentRef,
  type Ref,
  type RefObject,
} from 'react';
import * as THREE from 'three';
import { PLACES } from './layout';
import type { CameraApi, Selection } from './types';

const HOME_TARGET = new THREE.Vector3(0, -1, 0);
const HOME_RADIUS = 138;
const HOME_PHI = THREE.MathUtils.degToRad(70);

type Pose = { radius: number; phi: number; theta: number; x: number; y: number; z: number };

type Props = {
  ref: Ref<CameraApi>;
  selected: Selection;
  reduced: boolean;
  /** Current position of each resident, for focusing on whoever is selected. */
  positions: RefObject<Map<string, THREE.Vector3>>;
};

export default function CameraRig({ ref, selected, reduced, positions }: Props) {
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const tween = useRef<gsap.core.Tween | null>(null);
  const get = useThree((s) => s.get);
  const invalidate = useThree((s) => s.invalidate);
  const size = useThree((s) => s.size);

  // On phones the details sheet covers the lower half, so lift the subject above it.
  useEffect(() => {
    const camera = get().camera as THREE.PerspectiveCamera;
    const { width, height } = size;
    if (selected && width <= 640)
      camera.setViewOffset(width, height, 0, height * 0.22, width, height);
    else camera.clearViewOffset();
    invalidate();
  }, [selected, size, get, invalidate]);

  /** Narrow screens stand further back so the whole island fits. */
  const homeRadius = () => {
    const { width, height } = get().size;
    return HOME_RADIUS * Math.min(2.1, Math.max(1, 1.25 / (width / height)));
  };

  const read = (): Pose => {
    const target = controls.current!.target;
    const s = new THREE.Spherical().setFromVector3(get().camera.position.clone().sub(target));
    return { radius: s.radius, phi: s.phi, theta: s.theta, x: target.x, y: target.y, z: target.z };
  };

  const write = (p: Pose) => {
    const c = controls.current!;
    c.target.set(p.x, p.y, p.z);
    get().camera.position.setFromSphericalCoords(p.radius, p.phi, p.theta).add(c.target);
    c.update();
    invalidate();
  };

  const moveTo = (to: Partial<Pose>, duration: number, ease = 'power3.inOut') => {
    tween.current?.kill();
    if (!controls.current) return;
    const pose = read();
    // Turn the short way round.
    if (to.theta !== undefined) {
      const turn = Math.PI * 2;
      to.theta =
        pose.theta + ((((to.theta - pose.theta + Math.PI) % turn) + turn) % turn) - Math.PI;
    }
    if (reduced) return write({ ...pose, ...to });
    tween.current = gsap.to(pose, { ...to, duration, ease, onUpdate: () => write(pose) });
  };

  const home = (): Pose => ({
    radius: homeRadius(),
    phi: HOME_PHI,
    theta: 0,
    x: HOME_TARGET.x,
    y: HOME_TARGET.y,
    z: HOME_TARGET.z,
  });

  // Cinematic arrival: from high and far round to the front of the city.
  useEffect(() => {
    if (!controls.current) return;
    const end = home();
    if (reduced) write(end);
    else {
      write({ ...end, radius: end.radius * 2, phi: THREE.MathUtils.degToRad(42), theta: -1.5 });
      moveTo(end, 4.2, 'power2.inOut');
    }
    return () => {
      tween.current?.kill();
    };
    // Arrival plays once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!selected) return;
    if (selected.kind === 'place') {
      const [first] = PLACES.find((p) => p.id === selected.id)!.buildings;
      const group = PLACES.find((p) => p.id === selected.id)!.buildings;
      const x = group.reduce((n, b) => n + b.x, 0) / group.length;
      const z = group.reduce((n, b) => n + b.z, 0) / group.length;
      const outer = Math.hypot(first.x, first.z) > 20;
      moveTo(
        {
          x,
          y: first.y + 6,
          z,
          radius: selected.id === 'homes' ? 72 : selected.id === 'spire' ? 70 : 46,
          phi: THREE.MathUtils.degToRad(60),
          // Stand outside an outer building to face its front.
          theta: outer ? Math.atan2(x, z) : read().theta,
        },
        1.6
      );
    } else {
      const p = positions.current.get(selected.id);
      if (p)
        moveTo(
          {
            x: p.x,
            y: p.y + 2,
            z: p.z,
            radius: 26,
            phi: THREE.MathUtils.degToRad(22),
            theta: Math.atan2(p.x, p.z),
          },
          1.6
        );
    }
    // Only a new selection moves the camera.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected]);

  useImperativeHandle(ref, () => ({
    reset: () => moveTo(home(), 1.4),
    zoom: (factor) =>
      moveTo(
        { radius: THREE.MathUtils.clamp(read().radius * factor, 18, 260) },
        0.45,
        'power2.out'
      ),
    rotate: (radians) => moveTo({ theta: read().theta + radians }, 0.55, 'power2.out'),
  }));

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enablePan={false}
      enableDamping
      dampingFactor={0.08}
      rotateSpeed={0.7}
      zoomSpeed={0.9}
      minDistance={18}
      maxDistance={260}
      minPolarAngle={0.25}
      maxPolarAngle={Math.PI * 0.49}
      onStart={() => tween.current?.kill()}
    />
  );
}
