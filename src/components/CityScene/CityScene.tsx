import type { ReactNode } from 'react';
import { ART, CLOUDS, CURTAIN, LAYER_BOXES, artBoxStyle } from '../../data/environment';
import ArtImage from './ArtImage';
import Birds from './Birds';
import CloudStrip from './CloudStrip';
import Metro from './Metro';
import Waterfalls from './Waterfalls';
import WindowLights from './WindowLights';

import plateAvif from '../../assets/environment/plate.avif';
import plateWebp from '../../assets/environment/plate.webp';
import cityAvif from '../../assets/environment/city.avif';
import cityWebp from '../../assets/environment/city.webp';
import foregroundAvif from '../../assets/environment/foreground.avif';
import foregroundWebp from '../../assets/environment/foreground.webp';
import cloudsFarAvif from '../../assets/environment/clouds-far.avif';
import cloudsFarWebp from '../../assets/environment/clouds-far.webp';
import cloudsNearAvif from '../../assets/environment/clouds-near.avif';
import cloudsNearWebp from '../../assets/environment/clouds-near.webp';
import cloudsBackAvif from '../../assets/environment/clouds-back.avif';
import cloudsBackWebp from '../../assets/environment/clouds-back.webp';
import cloudsFrontAvif from '../../assets/environment/clouds-front.avif';
import cloudsFrontWebp from '../../assets/environment/clouds-front.webp';
import curtainAvif from '../../assets/environment/clouds-curtain.avif';
import curtainWebp from '../../assets/environment/clouds-curtain.webp';

const FULL = { x: 0, y: 0, w: ART.w, h: ART.h };

type LayerProps = {
  depth: number;
  z: string;
  anim: string;
  children: ReactNode;
  className?: string;
};

/** A stage-sized layer: outer element receives parallax, inner receives intro/scroll animation. */
function StageLayer({ depth, z, anim, children, className = '' }: LayerProps) {
  return (
    <div className={`stage-layer ${z}`} data-depth={depth}>
      <div className={`layer-inner ${className}`} data-anim={anim}>
        {children}
      </div>
    </div>
  );
}

/** One of the two great soft clouds. It drifts off to the right and returns from the left. */
function Curtain({ side }: { side: 'left' | 'right' }) {
  const { w, h, y, left, every } = CURTAIN;
  const x = side === 'left' ? left : left + every / 2;
  return (
    <div
      className={`curtain curtain--${side}`}
      data-anim={`curtain-${side}`}
      style={artBoxStyle({ x, y, w, h })}
    >
      <div className="curtain__drift">
        {[0, -every].map((from) => (
          <div key={from} className="curtain__cloud" style={{ left: `${(from / w) * 100}%` }}>
            <ArtImage
              avif={curtainAvif}
              webp={curtainWebp}
              box={{ x: 0, y: 0, ...ART }}
              size={{ w: 1400, h: 720 }}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * The layered cinematic environment. Layers are siblings inside the hero's
 * stacking context, so the HTML wordmark stands directly on the sky: every
 * cloud and every building passes in front of it.
 *
 *   z0 sky gradient (hero background)   z4 city + train + ambient details
 *   z1 sky and distant mountains        z5 near clouds, fog + parting clouds
 *   z2 wordmark (rendered by Hero)      z6 foreground mountains
 *   z3 far clouds and haze              z7 birds
 *
 * All clouds drift to the right; the wordmark and the city stay where they are.
 */
export default function CityScene() {
  return (
    <div
      className="city-scene"
      role="img"
      aria-label="A floating futuristic city of white towers, a glass observatory dome and an elevated railway, drifting above pink sunset clouds and violet mountains."
    >
      <StageLayer depth={3} z="z-[1]" anim="plate">
        <ArtImage avif={plateAvif} webp={plateWebp} box={FULL} size={ART} critical />
      </StageLayer>
      {/* Intro veil: the sky "arrives" by lifting this, so the plate itself is
          painted immediately and counts toward LCP. Transparent without JS. */}
      <div
        className="pointer-events-none absolute inset-0 z-[1] bg-[#050B29] opacity-0"
        data-anim="veil"
      />

      <StageLayer depth={6} z="z-[3]" anim="clouds-back">
        <CloudStrip avif={cloudsFarAvif} webp={cloudsFarWebp} band={CLOUDS.far} duration={210} />
        <CloudStrip
          avif={cloudsBackAvif}
          webp={cloudsBackWebp}
          band={CLOUDS.haze}
          duration={120}
          className="opacity-60"
        />
      </StageLayer>

      <StageLayer depth={10} z="z-[4]" anim="city">
        <ArtImage
          avif={cityAvif}
          webp={cityWebp}
          box={LAYER_BOXES.city}
          size={LAYER_BOXES.city}
          critical
        />
        <div className="absolute inset-0" data-anim="ambient">
          <WindowLights />
          <Waterfalls />
          <Metro />
        </div>
      </StageLayer>

      <StageLayer depth={15} z="z-[5]" anim="clouds-front">
        <CloudStrip
          avif={cloudsNearAvif}
          webp={cloudsNearWebp}
          band={CLOUDS.near}
          duration={140}
          className="opacity-90"
        />
        <CloudStrip
          avif={cloudsFrontAvif}
          webp={cloudsFrontWebp}
          band={CLOUDS.front}
          duration={76}
          className="opacity-75"
        />
        <Curtain side="left" />
        <Curtain side="right" />
      </StageLayer>

      <StageLayer depth={20} z="z-[6]" anim="foreground">
        <ArtImage
          avif={foregroundAvif}
          webp={foregroundWebp}
          box={LAYER_BOXES.foreground}
          size={LAYER_BOXES.foreground}
          critical
        />
      </StageLayer>

      <StageLayer depth={8} z="z-[7]" anim="ambient">
        <Birds />
      </StageLayer>
    </div>
  );
}
