// Teenz original sticker art: drawn as SVG (a few hundred bytes each, sharp at any size, no downloads).
// Real-sticker look: thick white outline, soft shadow, bold expressions. The characters and lettering are our own.
const INK = '#1B1330'
const BODY = 'M100 26C152 26 180 62 180 108C180 156 146 182 100 182C54 182 20 156 20 108C20 62 48 26 100 26Z'

const Wrap = ({ id, c1, c2, children, feet = false }) => (
  <svg viewBox="0 0 200 200" width="1em" height="1em" aria-hidden="true">
    <defs>
      <linearGradient id={`g-${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={c1} /><stop offset="1" stopColor={c2} /></linearGradient>
      <filter id="stk-sh" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="5" stdDeviation="4" floodColor="#000" floodOpacity="0.35" /></filter>
    </defs>
    <g filter="url(#stk-sh)">
      {feet && <><ellipse cx="68" cy="180" rx="20" ry="9" fill={c2} stroke="#fff" strokeWidth="10" /><ellipse cx="132" cy="180" rx="20" ry="9" fill={c2} stroke="#fff" strokeWidth="10" /></>}
      <path d={BODY} fill={`url(#g-${id})`} stroke="#fff" strokeWidth="12" strokeLinejoin="round" />
      <path d={BODY} fill={`url(#g-${id})`} />
      <ellipse cx="68" cy="58" rx="24" ry="11" fill="#fff" opacity="0.3" transform="rotate(-22 68 58)" />
      {children}
    </g>
  </svg>
)

const stroke = { stroke: INK, strokeWidth: 7, fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' }
const Open = ({ x, y = 102, r = 1, look = 0 }) => <g><ellipse cx={x} cy={y} rx={13 * r} ry={16 * r} fill="#fff" /><circle cx={x + 2 + look} cy={y + 2 - look * 1.4} r={8 * r} fill={INK} /><circle cx={x + 5 + look} cy={y - 2 - look * 1.4} r={3 * r} fill="#fff" /></g>
const Happy = ({ x }) => <path d={`M${x - 14} 108 Q${x} 86 ${x + 14} 108`} {...stroke} />
const Squint = ({ x, side }) => <path d={side < 0 ? `M${x - 12} 90 L${x + 9} 101 L${x - 12} 112` : `M${x + 12} 90 L${x - 9} 101 L${x + 12} 112`} {...stroke} />
const Closed = ({ x }) => <path d={`M${x - 13} 102 Q${x} 112 ${x + 13} 102`} {...stroke} />
const HeartEye = ({ x }) => <path d="M0 9C-15 -3 -13 -17 -4 -17C0 -17 0 -13 0 -11C0 -13 0 -17 4 -17C13 -17 15 -3 0 9Z" fill="#FF3B6B" stroke="#fff" strokeWidth="2.5" transform={`translate(${x} 102) scale(1.35)`} />
const Shades = () => <g><rect x="44" y="86" width="48" height="30" rx="12" fill="#111" /><rect x="108" y="86" width="48" height="30" rx="12" fill="#111" /><path d="M92 97H108" stroke="#111" strokeWidth="6" /><path d="M54 94H70" stroke="#fff" strokeWidth="4" opacity="0.45" strokeLinecap="round" /><path d="M118 94H134" stroke="#fff" strokeWidth="4" opacity="0.45" strokeLinecap="round" /></g>
const Smile = () => <path d="M78 128Q100 152 122 128" {...stroke} />
const Smirk = () => <path d="M80 134Q104 146 124 126" {...stroke} />
const Frown = () => <path d="M80 148Q100 126 120 148" {...stroke} />
const Flat = () => <path d="M82 138H118" {...stroke} />
const Small = () => <path d="M90 138Q100 146 110 138" {...stroke} />
const OMouth = () => <ellipse cx="100" cy="140" rx="10" ry="14" fill={INK} />
const BigD = () => <g><path d="M70 122Q100 176 130 122Z" fill={INK} stroke={INK} strokeWidth="6" strokeLinejoin="round" /><path d="M84 148Q100 138 116 148Q100 162 84 148Z" fill="#FF6B81" /></g>
const Tongue = () => <g><path d="M76 128Q100 150 124 128" {...stroke} /><path d="M92 140V156Q100 164 108 156V140Z" fill="#FF6B81" stroke={INK} strokeWidth="4" strokeLinejoin="round" /></g>
const Blush = ({ big }) => <g fill="#FF6B9D" opacity={big ? 0.75 : 0.5}><ellipse cx="52" cy="126" rx={big ? 15 : 11} ry={big ? 9 : 7} /><ellipse cx="148" cy="126" rx={big ? 15 : 11} ry={big ? 9 : 7} /></g>
const Tear = ({ x, y = 116 }) => <path d={`M${x} ${y}q-11 18 0 26q11 -8 0 -26z`} fill="#5BC0FF" stroke="#fff" strokeWidth="2.5" />
const Heart = ({ x, y, s = 1, rot = 0 }) => <path d="M0 9C-15 -3 -13 -17 -4 -17C0 -17 0 -13 0 -11C0 -13 0 -17 4 -17C13 -17 15 -3 0 9Z" fill="#FF3B6B" stroke="#fff" strokeWidth="3" transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`} />
const Spark = ({ x, y, s = 1, c = '#FFE066' }) => <path d="M0 -12Q2 -2 12 0Q2 2 0 12Q-2 2 -12 0Q-2 -2 0 -12Z" fill={c} stroke="#fff" strokeWidth="2.5" transform={`translate(${x} ${y}) scale(${s})`} />
const Brows = ({ angry }) => angry
  ? <g {...stroke} strokeWidth="9"><path d="M46 78L90 94" /><path d="M154 78L110 94" /></g>
  : <g {...stroke} strokeWidth="6"><path d="M52 80Q70 74 90 82" /><path d="M148 80Q130 74 110 82" /></g>
const Txt = ({ x, y, size, children, rot = 0, fill = '#fff', sw = 7 }) => <text x={x} y={y} fontSize={size} fontWeight="900" fontFamily="'Arial Black', Impact, system-ui, sans-serif" textAnchor="middle" fill={fill} stroke={INK} strokeWidth={sw} strokeLinejoin="round" paintOrder="stroke" transform={`rotate(${rot} ${x} ${y})`}>{children}</text>

const blob = (id, c1, c2, face) => ({ id, art: () => <Wrap id={id} c1={c1} c2={c2}>{face}</Wrap> })

export const BLOBS = [
  blob('blob-happy', '#FFD84D', '#FF9F43', <><Happy x={72} /><Happy x={128} /><Smile /><Blush /></>),
  blob('blob-lol', '#FFD84D', '#FF8A3D', <><Squint x={72} side={-1} /><Squint x={128} side={1} /><BigD /><Tear x={44} y={108} /><Tear x={156} y={108} /></>),
  blob('blob-love', '#FF8FB8', '#FF4F8B', <><HeartEye x={72} /><HeartEye x={128} /><Smile /><Heart x={32} y={40} s={0.9} rot={-18} /><Heart x={170} y={52} s={0.7} rot={16} /></>),
  blob('blob-cry', '#7CC8FF', '#3F8CFF', <><Open x={72} r={1.05} /><Open x={128} r={1.05} /><Brows /><Frown /><Tear x={60} /><Tear x={140} /></>),
  blob('blob-angry', '#FF7A6B', '#E5322D', <><Open x={72} y={106} /><Open x={128} y={106} /><Brows angry /><Frown /></>),
  blob('blob-cool', '#52E0C4', '#16A58C', <><Shades /><Smirk /><Spark x={166} y={50} s={0.8} /></>),
  blob('blob-shock', '#B79BFF', '#7A52F4', <><g transform="translate(72 100)"><circle r="19" fill="#fff" /><circle r="5" fill={INK} /></g><g transform="translate(128 100)"><circle r="19" fill="#fff" /><circle r="5" fill={INK} /></g><Brows /><OMouth /><Txt x={168} y={52} size={34} rot={14} fill="#FFE066" sw={6}>!</Txt></>),
  blob('blob-sleepy', '#8FA2FF', '#5568E8', <><Closed x={72} /><Closed x={128} /><Small /><Txt x={150} y={46} size={30} rot={10} sw={5}>Z</Txt><Txt x={172} y={26} size={22} rot={10} sw={4}>z</Txt></>),
  blob('blob-silly', '#9BEA6B', '#4DBB3A', <><Open x={72} r={0.95} /><Happy x={128} /><Tongue /><Blush /></>),
  blob('blob-party', '#FFA64D', '#F4622A', <><Happy x={72} /><Happy x={128} /><BigD /><path d="M70 52L100 12L130 52Z" fill="#FF3B6B" stroke="#fff" strokeWidth="7" strokeLinejoin="round" /><circle cx="100" cy="12" r="9" fill="#FFE066" stroke="#fff" strokeWidth="3" /><Spark x={24} y={70} s={0.8} c="#5BC0FF" /><Spark x={176} y={80} s={0.9} c="#FF6B9D" /></>),
  blob('blob-think', '#7BE6C6', '#2FB38F', <><Open x={72} look={4} /><Open x={128} look={4} /><Brows /><Flat /><Txt x={160} y={44} size={44} rot={12} fill="#FFE066" sw={7}>?</Txt></>),
  blob('blob-shy', '#FFA0C8', '#F0609F', <><Happy x={72} /><Happy x={128} /><Small /><Blush big /><Heart x={166} y={48} s={0.7} rot={14} /></>),
]

const word = (id, lines, c1, c2, rot, size = 70) => ({
  id,
  art: () => (
    <svg viewBox="0 0 200 200" width="1em" height="1em" aria-hidden="true">
      <defs>
        <linearGradient id={`g-${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={c1} /><stop offset="1" stopColor={c2} /></linearGradient>
        <filter id="stk-sh" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="5" stdDeviation="4" floodColor="#000" floodOpacity="0.35" /></filter>
      </defs>
      <g filter="url(#stk-sh)" transform={`rotate(${rot} 100 100)`}>
        {lines.map((t, i) => {
          const y = lines.length === 1 ? 120 : 92 + i * (size + 6)
          return (
            <g key={t}>
              <text x="100" y={y} fontSize={size} fontWeight="900" fontFamily="'Arial Black', Impact, system-ui, sans-serif" textAnchor="middle" fill="#fff" stroke="#fff" strokeWidth="22" strokeLinejoin="round" textLength={Math.min(176, t.length * size * 0.74)} lengthAdjust="spacingAndGlyphs">{t}</text>
              <text x="100" y={y} fontSize={size} fontWeight="900" fontFamily="'Arial Black', Impact, system-ui, sans-serif" textAnchor="middle" fill={`url(#g-${id})`} stroke={INK} strokeWidth="5" strokeLinejoin="round" paintOrder="stroke" textLength={Math.min(176, t.length * size * 0.74)} lengthAdjust="spacingAndGlyphs">{t}</text>
            </g>
          )
        })}
      </g>
    </svg>
  ),
})

export const WORDS = [
  word('word-lol', ['LOL'], '#FFE066', '#FF9F43', -6, 92),
  word('word-omg', ['OMG'], '#FF8FB8', '#FF3B6B', 5, 92),
  word('word-noway', ['NO', 'WAY'], '#7CC8FF', '#3F6BFF', -5, 70),
  word('word-yes', ['YES!'], '#8BEA6B', '#2FA84F', 4, 84),
  word('word-brb', ['BRB'], '#B79BFF', '#6C4DFF', -4, 92),
  word('word-gm', ['GOOD', 'MORNING'], '#FFD84D', '#FF8A3D', -4, 50),
  word('word-gn', ['GOOD', 'NIGHT'], '#8FA2FF', '#5568E8', 4, 56),
  word('word-wow', ['WOW'], '#52E0C4', '#16A58C', 6, 92),
  word('word-frfr', ['FR', 'FR'], '#FFA64D', '#F4622A', -5, 72),
  word('word-sike', ['SIKE'], '#FF7A6B', '#E5322D', 5, 84),
  word('word-slay', ['SLAY'], '#FF8FD8', '#B04DFF', -5, 84),
  word('word-bet', ['BET'], '#6BE0FF', '#1AA5E0', 4, 92),
]
