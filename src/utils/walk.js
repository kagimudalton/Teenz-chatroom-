// "Safe walk" cards travel as ordinary encrypted text. Only the card's id and wording are in the message;
// the live position lives in a short-lived document that only the two people can read.
export const WALK_PREFIX = '\u2063WALK\u2063'
export const encodeWalk = (w) => WALK_PREFIX + JSON.stringify({ id: String(w.id), m: Number(w.m) || 0, n: String(w.n || '').slice(0, 80) })
export const isWalk = (text) => typeof text === 'string' && text.startsWith(WALK_PREFIX)
export const decodeWalk = (text) => { try { const p = JSON.parse(text.slice(WALK_PREFIX.length)); return p && p.id ? p : null } catch { return null } }
export const walkPreview = () => '🚶 Safe walk'
