/** The hero's own artwork and ambient details, re-lit for evening and night. */
import cityAvif from '../../assets/environment/city.avif';
import cityWebp from '../../assets/environment/city.webp';
import cloudsAvif from '../../assets/environment/clouds-front.avif';
import cloudsWebp from '../../assets/environment/clouds-front.webp';
import farAvif from '../../assets/environment/clouds-far.avif';
import farWebp from '../../assets/environment/clouds-far.webp';
import foregroundAvif from '../../assets/environment/foreground.avif';
import foregroundWebp from '../../assets/environment/foreground.webp';
import plateAvif from '../../assets/environment/plate.avif';
import plateWebp from '../../assets/environment/plate.webp';
import { ART, CLOUDS, LAYER_BOXES, artBoxStyle, type ArtBox } from '../../data/environment';
import CloudStrip from '../CityScene/CloudStrip';
import Metro from '../CityScene/Metro';
import Waterfalls from '../CityScene/Waterfalls';
import WindowLights from '../CityScene/WindowLights';

const Layer = ({
  avif,
  webp,
  box,
  className,
}: {
  avif: string;
  webp: string;
  box: ArtBox;
  className: string;
}) => (
  <picture>
    <source srcSet={avif} type="image/avif" />
    <img
      className={className}
      src={webp}
      alt=""
      loading="lazy"
      decoding="async"
      style={artBoxStyle(box)}
    />
  </picture>
);

export default function ArtCity({ variant }: { variant: 'evening' | 'night' }) {
  const full = { x: 0, y: 0, w: ART.w, h: ART.h };
  return (
    <div className={`artcity artcity--${variant}`} aria-hidden="true">
      <div className="artcity__stage">
        <Layer avif={plateAvif} webp={plateWebp} box={full} className="artcity__plate" />
        <div className="artcity__plate artcity__far">
          <CloudStrip avif={farAvif} webp={farWebp} band={CLOUDS.far} duration={210} />
        </div>
        <div className="artcity__sky" />
        {variant === 'night' && <div className="artcity__moon" />}
        <div className="artcity__stars amb" />
        <Layer
          avif={cityAvif}
          webp={cityWebp}
          box={LAYER_BOXES.city}
          className="artcity__reflection"
        />
        <Layer avif={cityAvif} webp={cityWebp} box={LAYER_BOXES.city} className="artcity__city" />
        <WindowLights />
        <Waterfalls />
        <Metro />
        <div className="artcity__clouds amb-scope">
          <CloudStrip avif={cloudsAvif} webp={cloudsWebp} band={CLOUDS.front} duration={90} />
        </div>
        <Layer
          avif={foregroundAvif}
          webp={foregroundWebp}
          box={LAYER_BOXES.foreground}
          className="artcity__fore"
        />
        <div className="artcity__fog" />
      </div>
    </div>
  );
}
