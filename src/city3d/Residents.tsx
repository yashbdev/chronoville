import { Html } from '@react-three/drei';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import * as THREE from 'three';
import { RESIDENTS } from '@/data/residents';
import { disposeObject } from './landscape';
import { ROUTES, buildFigure, pose } from './people';
import type { Selection } from './types';

type Props = {
  time: RefObject<number>;
  positions: RefObject<Map<string, THREE.Vector3>>;
  selected: Selection;
  onSelect: (s: Selection) => void;
};

const SCALE = 0.62;

export default function Residents({ time, positions, selected, onSelect }: Props) {
  const figures = useMemo(
    () => RESIDENTS.map((r) => ({ resident: r, ...buildFigure(r.look) })),
    []
  );
  const roots = useRef<Array<THREE.Group | null>>([]);
  const last = useRef(-1);

  useEffect(() => () => figures.forEach((f) => disposeObject(f.group)), [figures]);

  useFrame(() => {
    const t = time.current;
    const walking = t !== last.current;
    last.current = t;
    figures.forEach((f, i) => {
      const root = roots.current[i];
      if (!root) return;
      let spot = positions.current.get(f.resident.id);
      if (!spot) positions.current.set(f.resident.id, (spot = new THREE.Vector3()));
      const heading = pose(ROUTES[f.resident.id], t, spot);
      root.position.copy(spot);
      f.group.rotation.y = heading;
      const step = Math.sin(t * 7 + i * 1.3);
      f.group.position.y = Math.abs(Math.cos(t * 7 + i * 1.3)) * (walking ? 0.05 : 0);
      f.legs[0].rotation.x = step * 0.55;
      f.legs[1].rotation.x = -step * 0.55;
    });
  });

  const click = (e: ThreeEvent<MouseEvent>, i: number) => {
    e.stopPropagation();
    if (e.delta > 6) return; // a drag, not a click
    onSelect({ kind: 'resident', id: figures[i].resident.id });
  };

  return (
    <>
      {figures.map((f, i) => {
        const active = selected?.kind === 'resident' && selected.id === f.resident.id;
        return (
          <group key={f.resident.id} ref={(el) => void (roots.current[i] = el)}>
            <primitive object={f.group} scale={SCALE} />
            <mesh position={[0, 3, 0]} scale={active ? 1.7 : 1}>
              <octahedronGeometry args={[0.28]} />
              <meshBasicMaterial color={active ? '#ff96d5' : '#00e5ff'} toneMapped={false} />
            </mesh>
            {/* A generous invisible target, so small figures are easy to tap. */}
            <mesh
              position={[0, 1.6, 0]}
              visible={false}
              userData={{ resident: true }}
              onClick={(e) => click(e, i)}
              onPointerOver={(e) => {
                e.stopPropagation();
                document.body.style.cursor = 'pointer';
              }}
              onPointerOut={() => (document.body.style.cursor = '')}
            >
              <cylinderGeometry args={[1.2, 1.2, 3.8, 8]} />
            </mesh>
            {active && (
              <Html position={[0, 4, 0]} center zIndexRange={[5, 0]} className="c3d-tag">
                {f.resident.name}
              </Html>
            )}
          </group>
        );
      })}
    </>
  );
}
