// Patterned wallpapers: small original tiles drawn in SVG, repeated over a base colour (no image files, so they work offline).
const tile = (size, shapes, base, ink = 'rgba(255,255,255,0.09)') => {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${size}' height='${size}' viewBox='0 0 ${size} ${size}'><g fill='${ink}' stroke='${ink}' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'>${shapes}</g></svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${base}`
}
const DARK_INK = 'rgba(0,0,0,0.10)'
export const PATTERN_WALLPAPERS = [
  { id: 'p-dots', name: 'Dots', type: 'pattern', value: tile(36, "<circle cx='9' cy='9' r='2.2' stroke='none'/><circle cx='27' cy='27' r='2.2' stroke='none'/>", '#12182b') },
  { id: 'p-waves', name: 'Waves', type: 'pattern', value: tile(60, "<path d='M0 20 Q15 8 30 20 T60 20' fill='none'/><path d='M0 46 Q15 34 30 46 T60 46' fill='none'/>", '#0b2b3a') },
  { id: 'p-grid', name: 'Grid', type: 'pattern', value: tile(44, "<path d='M0 0H44M0 0V44' fill='none'/>", '#17132e', 'rgba(255,255,255,0.07)') },
  { id: 'p-stars', name: 'Stars', type: 'pattern', value: tile(70, "<path d='M20 10l3 7 7 1-5 5 1 8-6-4-6 4 1-8-5-5 7-1z' stroke='none'/><circle cx='54' cy='50' r='2' stroke='none'/><circle cx='56' cy='14' r='1.4' stroke='none'/>", '#0e0b24') },
  { id: 'p-hearts', name: 'Hearts', type: 'pattern', value: tile(64, "<path d='M20 26c-8-6-9-12-4-14 3-1 4 1 4 2 0-1 1-3 4-2 5 2 4 8-4 14z' stroke='none'/><path d='M50 56c-6-4-7-9-3-11 2-1 3 1 3 2 0-1 1-3 3-2 4 2 3 6-3 11z' stroke='none'/>", '#2a0f22', 'rgba(255,255,255,0.08)') },
  { id: 'p-diamond', name: 'Diamonds', type: 'pattern', value: tile(48, "<path d='M24 6l14 18-14 18-14-18z' fill='none'/>", '#10221d', 'rgba(255,255,255,0.07)') },
  { id: 'p-triangles', name: 'Triangles', type: 'pattern', value: tile(56, "<path d='M14 40l10-18 10 18z' fill='none'/><path d='M40 18l6-10 6 10z' stroke='none'/>", '#241a0b', 'rgba(255,255,255,0.07)') },
  { id: 'p-bubbles', name: 'Bubbles', type: 'pattern', value: tile(80, "<circle cx='18' cy='20' r='10' fill='none'/><circle cx='56' cy='54' r='14' fill='none'/><circle cx='60' cy='16' r='4' stroke='none'/>", '#0d1f33') },
  { id: 'p-confetti', name: 'Confetti', type: 'pattern', value: tile(72, "<rect x='10' y='12' width='9' height='3' rx='1.5' stroke='none' transform='rotate(30 14 13)'/><rect x='44' y='28' width='9' height='3' rx='1.5' stroke='none' transform='rotate(-40 48 29)'/><circle cx='26' cy='52' r='2.4' stroke='none'/><rect x='58' y='58' width='8' height='3' rx='1.5' stroke='none' transform='rotate(70 62 59)'/>", '#1a1030') },
  { id: 'p-paper', name: 'Paper', type: 'pattern', value: tile(32, "<circle cx='6' cy='6' r='1.3' stroke='none'/><circle cx='22' cy='20' r='1.3' stroke='none'/>", '#efe9dd', DARK_INK) },
  { id: 'p-mint', name: 'Mint Waves', type: 'pattern', value: tile(60, "<path d='M0 20 Q15 8 30 20 T60 20' fill='none'/><path d='M0 46 Q15 34 30 46 T60 46' fill='none'/>", '#d9f2e6', 'rgba(0,80,60,0.12)') },
  { id: 'p-sky', name: 'Sky Dots', type: 'pattern', value: tile(36, "<circle cx='9' cy='9' r='2.2' stroke='none'/><circle cx='27' cy='27' r='2.2' stroke='none'/>", '#dcecff', 'rgba(0,60,140,0.12)') },
]

