import { WATERFALLS, WATERFALL_MIST, artBoxStyle } from '../../data/environment';

/** Falling-water shimmer and soft mist laid over the painted waterfalls. */
export default function Waterfalls() {
  return (
    <>
      {WATERFALLS.map((box, i) => (
        <div
          key={i}
          className="waterfall"
          style={{ ...artBoxStyle(box), animationDelay: `${i * -0.37}s` }}
        />
      ))}
      <div className="waterfall-mist" style={artBoxStyle(WATERFALL_MIST)} />
    </>
  );
}
