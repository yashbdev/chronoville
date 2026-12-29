/** Everything inside the canvas: the island, its moving parts and the time of day. */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type Ref } from 'react';
import type * as THREE from 'three';
import CameraRig from './CameraRig';
import { createDiorama, type Lights } from './diorama';
import Places from './Places';
import Residents from './Residents';
import type { CameraApi, Selection } from './types';

type Props = {
  cameraRef: Ref<CameraApi>;
  isNight: boolean;
  playing: boolean;
  reduced: boolean;
  small: boolean;
  shadows: boolean;
  selected: Selection;
  onSelect: (s: Selection) => void;
  onReady: () => void;
};

export default function World({
  cameraRef,
  isNight,
  playing,
  reduced,
  small,
  shadows,
  selected,
  onSelect,
  onReady,
}: Props) {
  const invalidate = useThree((s) => s.invalidate);
  const diorama = useMemo(() => createDiorama(small), [small]);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const sun = useRef<THREE.DirectionalLight>(null);
  const spireGlow = useRef<THREE.PointLight>(null);
  const plazaGlow = useRef<THREE.PointLight>(null);
  const fog = useRef<THREE.Fog>(null);
  const time = useRef(0);
  const blend = useRef(isNight ? 1 : 0);
  const applied = useRef(-1);
  const positions = useRef(new Map<string, THREE.Vector3>());
  const ready = useRef(false);

  useEffect(() => () => diorama.dispose(), [diorama]);

  useEffect(() => {
    invalidate();
  }, [isNight, selected, shadows, invalidate]);

  useFrame((_, delta) => {
    if (!ready.current) {
      ready.current = true;
      onReady();
    }
    if (playing) time.current += Math.min(delta, 0.05);
    const t = time.current;

    const goal = isNight ? 1 : 0;
    if (blend.current !== goal) {
      const step = reduced ? 1 : Math.min(delta, 0.05) / 1.4;
      blend.current =
        goal > blend.current
          ? Math.min(goal, blend.current + step)
          : Math.max(goal, blend.current - step);
      invalidate();
    }
    const n = blend.current;
    diorama.tick(t, n, selected?.kind === 'resident');
    const lights = {
      hemi: hemi.current,
      sun: sun.current,
      fog: fog.current,
      spire: spireGlow.current,
      plaza: plazaGlow.current,
    };
    if (
      applied.current === n ||
      !lights.hemi ||
      !lights.sun ||
      !lights.fog ||
      !lights.spire ||
      !lights.plaza
    )
      return;
    applied.current = n;
    diorama.relight(n, lights as Lights);
  });

  return (
    <>
      <fog ref={fog} attach="fog" args={['#e9b9e4', 170, 480]} />
      <hemisphereLight ref={hemi} />
      <directionalLight
        ref={sun}
        castShadow={shadows}
        shadow-mapSize={small ? [1024, 1024] : [2048, 2048]}
        shadow-camera-left={-55}
        shadow-camera-right={55}
        shadow-camera-top={55}
        shadow-camera-bottom={-55}
        shadow-camera-near={1}
        shadow-camera-far={220}
        shadow-bias={-0.0005}
        shadow-normalBias={0.4}
      />
      <pointLight
        ref={spireGlow}
        position={[-2.5, 26, 3]}
        color="#00e5ff"
        distance={55}
        intensity={0}
      />
      <pointLight
        ref={plazaGlow}
        position={[2, 9, 10]}
        color="#b58cff"
        distance={45}
        intensity={0}
      />

      {diorama.objects.map((object) => (
        <primitive key={object.uuid} object={object} />
      ))}

      <Places selected={selected} onSelect={onSelect} />
      <Residents time={time} positions={positions} selected={selected} onSelect={onSelect} />
      <CameraRig ref={cameraRef} selected={selected} reduced={reduced} positions={positions} />
    </>
  );
}
