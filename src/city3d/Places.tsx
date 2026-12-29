import { Html } from '@react-three/drei';
import type { ThreeEvent } from '@react-three/fiber';
import type { BuildingType } from './architecture';
import { PLACES, type Placement } from './layout';
import type { Selection } from './types';

/** Approximate width, height and depth of each building, for picking and highlighting. */
const SIZE: Record<BuildingType, [number, number, number]> = {
  house: [7, 8, 5.2],
  houseViolet: [7, 8, 5.2],
  villa: [7.4, 6.5, 5],
  coffee: [7.4, 6, 6],
  grocery: [8, 5.6, 6],
  company: [11, 17, 7],
  office: [7.4, 11.5, 7.4],
  university: [12.4, 12.5, 7],
  hospital: [11.4, 12, 6.4],
  tower: [4.4, 14.5, 4.4],
  pavilion: [9.6, 7, 4.8],
  spire: [7.8, 31, 7.8],
  observatory: [9.6, 13, 9.6],
};

export default function Places({
  selected,
  onSelect,
}: {
  selected: Selection;
  onSelect: (s: Selection) => void;
}) {
  return (
    <>
      {PLACES.map((place) => {
        const active = selected?.kind === 'place' && selected.id === place.id;
        const click = (e: ThreeEvent<MouseEvent>) => {
          // Residents win over the building behind or in front of them.
          if (e.intersections.some((hit) => hit.object.userData.resident)) return;
          e.stopPropagation();
          if (e.delta <= 6) onSelect({ kind: 'place', id: place.id });
        };
        return place.buildings.map((b: Placement, i) => {
          const [w, h, d] = SIZE[b.type].map((n) => n * b.scale);
          return (
            <group key={`${place.id}-${i}`} position={[b.x, b.y, b.z]} rotation-y={b.ry}>
              <mesh
                position-y={h / 2}
                visible={false}
                onClick={click}
                onPointerOver={(e) => {
                  e.stopPropagation();
                  document.body.style.cursor = 'pointer';
                }}
                onPointerOut={() => (document.body.style.cursor = '')}
              >
                <boxGeometry args={[w, h, d]} />
              </mesh>
              {active && (
                <mesh rotation-x={-Math.PI / 2} position-y={0.25}>
                  <ringGeometry args={[Math.max(w, d) * 0.58, Math.max(w, d) * 0.66, 64]} />
                  <meshBasicMaterial
                    color="#00e5ff"
                    toneMapped={false}
                    transparent
                    opacity={0.95}
                  />
                </mesh>
              )}
              {active && i === 0 && (
                <Html position={[0, h + 1.5, 0]} center zIndexRange={[5, 0]} className="c3d-tag">
                  {place.name}
                </Html>
              )}
            </group>
          );
        });
      })}
    </>
  );
}
