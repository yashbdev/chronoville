import { PerformanceMonitor } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { useEffect, useState, type ComponentProps } from 'react';
import * as THREE from 'three';
import World from './World';

type Props = Omit<ComponentProps<typeof World>, 'small' | 'shadows'> & { onLost: () => void };

export default function CityCanvas({ onLost, ...world }: Props) {
  const [small] = useState(() => matchMedia('(max-width: 800px), (pointer: coarse)').matches);
  const maxDpr = Math.min(window.devicePixelRatio || 1, small ? 1.5 : 2);
  const [dpr, setDpr] = useState(maxDpr);
  const [shadows, setShadows] = useState(true);
  const [visible, setVisible] = useState(!document.hidden);

  useEffect(() => {
    const onChange = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, []);

  return (
    <Canvas
      shadows={{ type: THREE.PCFShadowMap }}
      dpr={dpr}
      // With animation paused, frames are drawn only when something changes.
      frameloop={!visible ? 'never' : world.playing ? 'always' : 'demand'}
      camera={{ fov: 34, near: 1, far: 1200, position: [0, 60, 200] }}
      gl={{
        antialias: true,
        powerPreference: 'high-performance',
        toneMapping: THREE.NeutralToneMapping,
      }}
      onCreated={({ gl }) =>
        gl.domElement.addEventListener('webglcontextlost', onLost, { once: true })
      }
    >
      {/* Lowers resolution first, then drops shadows, if frames stay slow. */}
      {world.playing && (
        <PerformanceMonitor
          onDecline={() => {
            if (dpr > 1) setDpr(Math.max(1, dpr - 0.35));
            else setShadows(false);
          }}
          onIncline={() => setDpr(Math.min(maxDpr, dpr + 0.2))}
        />
      )}
      <World {...world} small={small} shadows={shadows} />
    </Canvas>
  );
}
