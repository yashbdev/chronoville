/**
 * CHRONOVILLE wordmark drawn as vector glyphs traced from the approved
 * design (heavy geometric caps with chamfered outer corners). Each glyph is
 * its own group so the intro can raise the letters in a staggered, masked
 * reveal; the SVG viewport acts as the mask.
 */
const GLYPHS = [
  'M88 201 L203 201 L203 235 L97 235 L97 332 L203 332 L203 371 L89.5 371 L63 344.5 L63 226Z',
  'M216 201 L250 201 L250 262 L320 262 L320 201 L354 201 L354 371 L320 371 L320 300 L250 300 L250 371 L216 371Z',
  'M367 201 L476.5 201 L502 226.5 L502 284 L481 305 L458.4 305 L513 371 L467.4 371 L414.6 305 L400 305 L400 371 L367 371ZM400 235 L468 235 L468 272 L400 272Z',
  'M536 201 L631 201 L654 224 L654 346.5 L629.5 371 L537.5 371 L513 346.5 L513 224ZM547 235 L620 235 L620 332 L547 332Z',
  'M666 201 L694.5 201 L776 302.9 L776 201 L809 201 L809 371 L779.7 371 L699 261 L699 371 L666 371Z',
  'M845 201 L935 201 L958 224 L958 346.5 L933.5 371 L846.5 371 L822 346.5 L822 224ZM856 235 L924 235 L924 332 L856 332Z',
  'M958.5 201 L995.5 201 L1037.5 314 L1079.5 201 L1114 201 L1051 371 L1023.5 371Z',
  'M1123 201 L1157 201 L1157 371 L1123 371Z',
  'M1169 201 L1203 201 L1203 332 L1279 332 L1279 371 L1169 371Z',
  'M1289 201 L1322 201 L1322 332 L1400 332 L1400 371 L1289 371Z',
  'M1429.5 201 L1533 201 L1533 235 L1444 235 L1444 262 L1524 262 L1524 300 L1444 300 L1444 332 L1533 332 L1533 371 L1429.5 371 L1410 351.5 L1410 220.5Z',
];

export default function Wordmark({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="63 201 1470 170"
      className={className}
      aria-hidden="true"
      focusable="false"
      shapeRendering="geometricPrecision"
    >
      {GLYPHS.map((d, i) => (
        <g key={i} className="wm-glyph">
          <path d={d} fill="currentColor" fillRule="evenodd" />
        </g>
      ))}
    </svg>
  );
}
