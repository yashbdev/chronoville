/** Stylised buildings in the language of the hero city: white stone, blue domes, arched glass. Origin = bottom centre. */
type Props = { x: number; y: number; s?: number };

const Win = ({ x, y, w = 14, h = 20 }: { x: number; y: number; w?: number; h?: number }) => (
  <path
    className="cw-win"
    d={`M${x} ${y + h} V${y + w / 2} a${w / 2} ${w / 2} 0 0 1 ${w} 0 V${y + h}Z`}
  />
);

const Block = ({ x, y, w, h }: { x: number; y: number; w: number; h: number }) => (
  <>
    <rect x={x} y={y} width={w} height={h} rx="5" className="cw-wall" />
    <rect x={x + w * 0.72} y={y} width={w * 0.28} height={h} rx="5" className="cw-shade" />
    <rect x={x - 4} y={y - 5} width={w + 8} height="9" rx="4" className="cw-trim" />
  </>
);

const Sign = ({ y, text, w }: { y: number; text: string; w: number }) => (
  <g>
    <rect x={-w / 2} y={y} width={w} height="18" rx="9" fill="#0a1240" />
    <text x="0" y={y + 12.5} className="cw-sign">
      {text}
    </text>
  </g>
);

const Awning = ({ y, a, b }: { y: number; a: string; b: string }) => (
  <g>
    {Array.from({ length: 8 }, (_, i) => (
      <path key={i} d={`M${-64 + i * 16} ${y} h16 v14 a8 8 0 0 1-16 0Z`} fill={i % 2 ? a : b} />
    ))}
  </g>
);

const at = ({ x, y, s = 1 }: Props) => `translate(${x} ${y}) scale(${s})`;

export const House = ({ roof = '#5d7cf2', ...p }: Props & { roof?: string }) => (
  <g transform={at(p)}>
    <Block x={-52} y={-78} w={104} h={78} />
    <path d="M-64 -76 Q-30 -92 0 -124 Q30 -92 64 -76Z" fill={roof} />
    <path d="M0 -124 Q30 -92 64 -76 L20 -76Z" fill="#0a1240" opacity="0.18" />
    <Win x={-40} y={-62} />
    <Win x={26} y={-62} />
    <Win x={-10} y={-44} w={20} h={44} />
  </g>
);

export const Coffee = (p: Props) => (
  <g transform={at(p)}>
    <Block x={-62} y={-104} w={124} h={104} />
    <Win x={-44} y={-94} />
    <Win x={-7} y={-94} />
    <Win x={30} y={-94} />
    <Sign y={-70} text="COFFEE" w={74} />
    <Awning y={-48} a="#ff96d5" b="#fff" />
    <rect x="-48" y="-28" width="42" height="28" rx="3" className="cw-win" />
    <rect x="12" y="-30" width="26" height="30" rx="3" fill="#3b2f78" />
  </g>
);

export const Grocery = (p: Props) => (
  <g transform={at(p)}>
    <Block x={-66} y={-92} w={132} h={92} />
    <Sign y={-84} text="GROCERY" w={84} />
    <Awning y={-58} a="#2fbf9b" b="#fff" />
    <rect x="-52" y="-36" width="104" height="36" rx="3" className="cw-win" />
    {[-44, -16, 12].map((x, i) => (
      <g key={x}>
        <rect x={x} y="-14" width="24" height="14" fill="#9b6a43" />
        {[4, 12, 20].map((dx) => (
          <circle
            key={dx}
            cx={x + dx}
            cy="-15"
            r="4.5"
            fill={['#ff8a5c', '#ff5d8f', '#9ad65b'][i]}
          />
        ))}
      </g>
    ))}
  </g>
);

export const Hospital = (p: Props) => (
  <g transform={at(p)}>
    <Block x={-82} y={-118} w={164} h={118} />
    <Block x={-36} y={-168} w={72} h={50} />
    <path d="M-30 -171 A30 30 0 0 1 30 -171Z" className="cw-dome" />
    <circle cx="0" cy="-142" r="15" fill="#fff" />
    <path d="M-4 -153 h8 v7 h7 v8 h-7 v7 h-8 v-7 h-7 v-8 h7Z" fill="#00b8d9" />
    {[-70, -46, 32, 56].map((x) => (
      <g key={x}>
        <Win x={x} y={-102} />
        <Win x={x} y={-66} />
      </g>
    ))}
    <Sign y={-72} text="HOSPITAL" w={56} />
    <Win x={-18} y={-46} w={36} h={46} />
  </g>
);

export const University = (p: Props) => (
  <g transform={at(p)}>
    <Block x={-102} y={-86} w={204} h={86} />
    <path d="M-62 -90 L0 -126 L62 -90Z" className="cw-trim" />
    <Block x={-30} y={-148} w={60} h={34} />
    <path d="M-34 -151 A34 36 0 0 1 34 -151Z" className="cw-dome" />
    <path d="M0 -187 v-22" stroke="#e8ecff" strokeWidth="3" />
    <circle cx="0" cy="-212" r="4" fill="#00e5ff" />
    {[-52, -30, -8, 14, 36].map((x) => (
      <rect key={x} x={x + 2} y="-82" width="11" height="70" rx="4" className="cw-trim" />
    ))}
    <Win x={-90} y={-66} w={20} h={40} />
    <Win x={70} y={-66} w={20} h={40} />
    <rect x="-66" y="-12" width="132" height="12" rx="3" className="cw-shade" />
    <Sign y={-108} text="UNIVERSITY" w={84} />
  </g>
);

export const Office = ({ name = 'OFFICES', ...p }: Props & { name?: string }) => (
  <g transform={at(p)}>
    <path d="M-58 0 V-168 Q-58 -198 0 -204 Q58 -198 58 -168 V0Z" className="cw-glass" />
    <path d="M20 0 V-201 Q58 -196 58 -168 V0Z" fill="#0a1240" opacity="0.18" />
    {Array.from({ length: 5 }, (_, r) =>
      [-42, -18, 6, 30].map((x) => (
        <rect
          key={`${r}${x}`}
          x={x}
          y={-170 + r * 27}
          width="14"
          height="17"
          rx="3"
          className="cw-win"
        />
      ))
    )}
    <Sign y={-32} text={name} w={92} />
  </g>
);

export const Cypress = (p: Props) => (
  <g transform={at(p)}>
    <rect x="-3" y="-10" width="6" height="10" fill="#6d4a3a" />
    <path d="M0 -92 C18 -66 17 -22 0 -8 C-17 -22 -18 -66 0 -92Z" className="cw-leaf" />
  </g>
);

export const Blossom = ({ tint = '#d96fe0', ...p }: Props & { tint?: string }) => (
  <g transform={at(p)}>
    <path d="M0 0 V-28" stroke="#6d4a3a" strokeWidth="6" />
    <g className="cw-crown">
      <circle cx="-14" cy="-34" r="17" fill={tint} />
      <circle cx="14" cy="-36" r="18" fill={tint} />
      <circle cx="0" cy="-50" r="20" fill={tint} />
      <circle cx="-5" cy="-54" r="9" fill="#fff" opacity="0.28" />
    </g>
  </g>
);
