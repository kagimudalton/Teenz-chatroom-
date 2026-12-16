import { doc, updateDoc, getDoc } from 'firebase/firestore'
import { db } from './firebase.js'

export const PRESET_THEMES = [
  { id: 'purple', name: 'Purple', primary: '#6C4DFF', secondary: '#00E5FF', bg: 'linear-gradient(135deg, #0F0C29, #302B63, #24243E)' },
  { id: 'green', name: 'Lime Green', primary: '#00FF88', secondary: '#00E5FF', bg: 'linear-gradient(135deg, #001a0e, #003320, #004d2e)' },
  { id: 'red', name: 'Red', primary: '#FF4444', secondary: '#FF8C00', bg: 'linear-gradient(135deg, #1a0000, #330000, #4d0000)' },
  { id: 'blue', name: 'Ocean Blue', primary: '#0088FF', secondary: '#00E5FF', bg: 'linear-gradient(135deg, #000d1a, #001a33, #00264d)' },
  { id: 'pink', name: 'Pink', primary: '#FF6B9D', secondary: '#C44DFF', bg: 'linear-gradient(135deg, #1a0011, #330022, #4d0033)' },
  { id: 'gold', name: 'Gold', primary: '#FFD700', secondary: '#FF8C00', bg: 'linear-gradient(135deg, #1a1400, #332800, #4d3c00)' },
  { id: 'cyan', name: 'Cyan', primary: '#00E5FF', secondary: '#00FF88', bg: 'linear-gradient(135deg, #001a1a, #003333, #004d4d)' },
  { id: 'orange', name: 'Orange', primary: '#FF6B00', secondary: '#FFD700', bg: 'linear-gradient(135deg, #1a0a00, #331400, #4d1e00)' },
]

// text colour that stays readable on top of the accent colour (white on dark accents, near-black on bright ones like gold or lime)
const onAccent = (hex) => {
  const n = parseInt(hex.replace('#', '').slice(0, 6), 16)
  const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4) }
  const lum = 0.2126 * f((n >> 16) & 255) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255)
  return lum > 0.4 ? '#0B0F14' : '#FFFFFF'
}

export const applyTheme = (theme) => {
  const root = document.documentElement
  root.style.setProperty('--accent-purple', theme.primary)
  root.style.setProperty('--accent-cyan', theme.secondary)
  root.style.setProperty('--accent-purple-glow', theme.primary + '55')
  root.style.setProperty('--border-accent', theme.primary + '66')
  root.style.setProperty('--bubble-mine', theme.primary)
  root.style.setProperty('--accent-on', onAccent(theme.primary))
}

// ---- Dark / Light / System ----
const MODE_KEY = 'teenz_mode'
export const getMode = () => { try { return localStorage.getItem(MODE_KEY) || 'system' } catch { return 'system' } }
const resolveMode = (m) => (m === 'system' ? (window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : m)
export const applyMode = (mode = getMode()) => {
  const r = resolveMode(mode)
  document.documentElement.dataset.mode = r
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', r === 'light' ? '#FFFFFF' : '#0E1116')
}
export const saveMode = (mode) => { try { localStorage.setItem(MODE_KEY, mode) } catch { /* ignore */ } applyMode(mode) }
export const initMode = () => {
  applyMode()
  applyAnim()
  applyAppearance()
  try { window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => { if (getMode() === 'system') applyMode('system') }) } catch { /* ignore */ }
}

// ---- Animations: full / calm / off ----
const ANIM_KEY = 'teenz_anim'
export const getAnim = () => { try { return localStorage.getItem(ANIM_KEY) || 'full' } catch { return 'full' } }
export const applyAnim = (a = getAnim()) => { document.documentElement.dataset.anim = a }
export const saveAnim = (a) => { try { localStorage.setItem(ANIM_KEY, a) } catch { /* ignore */ } applyAnim(a) }

export const saveTheme = async (userId, theme) => {
  await updateDoc(doc(db, 'users', userId), { theme })
  applyTheme(theme)
}

export const loadUserTheme = async (userId) => {
  const snap = await getDoc(doc(db, 'users', userId))
  if (snap.exists() && snap.data().theme) {
    applyTheme(snap.data().theme)
    return snap.data().theme
  }
  return PRESET_THEMES[0]
}

// ---- Glass effect and text size ----
const GLASS_KEY = 'teenz_glass'
export const getGlass = () => { try { return localStorage.getItem(GLASS_KEY) || 'on' } catch { return 'on' } }
export const saveGlass = (v) => { try { localStorage.setItem(GLASS_KEY, v) } catch { /* ignore */ } applyAppearance() }
const SCALE_KEY = 'teenz_text_scale'
export const TEXT_SCALES = [{ id: 'sm', label: 'Small', pct: 92 }, { id: 'md', label: 'Normal', pct: 100 }, { id: 'lg', label: 'Large', pct: 112 }, { id: 'xl', label: 'Huge', pct: 126 }]
export const getTextScale = () => { try { return localStorage.getItem(SCALE_KEY) || 'md' } catch { return 'md' } }
export const saveTextScale = (v) => { try { localStorage.setItem(SCALE_KEY, v) } catch { /* ignore */ } applyAppearance() }
export const applyAppearance = () => {
  const r = document.documentElement
  r.dataset.glass = getGlass()
  const pct = (TEXT_SCALES.find((t) => t.id === getTextScale()) || TEXT_SCALES[1]).pct
  r.style.fontSize = pct === 100 ? '' : `${pct}%`
}
