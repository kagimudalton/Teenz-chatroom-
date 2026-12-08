// Every person has a "vibe" colour, always the same one, taken from their id.
// It gives each chat its own glow, so no two conversations look alike.
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) } return h >>> 0 }
export const vibeHue = (id) => hash(String(id || 'x')) % 360
export const vibeOf = (id) => `hsl(${vibeHue(id)} 88% 62%)`
export const vibePair = (a, b) => `linear-gradient(135deg, ${vibeOf(a)}, ${vibeOf(b)})`
