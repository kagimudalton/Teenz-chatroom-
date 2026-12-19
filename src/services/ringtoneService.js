import { putBlob, getBlob, delBlob } from './blobStore.js'
// Ring sounds made with the Web Audio API (no sound files needed)
let audioCtx = null
let ringtoneInterval = null
let ringbackInterval = null
let isRinging = false
let isRingback = false

const getCtx = () => {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)()
  if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {})
  return audioCtx
}

// Phones/WebViews block sound until the user has touched the screen once. Call this on the first touch.
export const unlockAudio = () => {
  try { getCtx() } catch { /* no audio available */ }
}

const tone = (freqs, seconds, volume = 0.25) => {
  const ctx = getCtx()
  const gain = ctx.createGain()
  gain.connect(ctx.destination)
  const now = ctx.currentTime
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.03)
  gain.gain.setValueAtTime(volume, now + seconds - 0.08)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds)
  freqs.forEach((f) => {
    const osc = ctx.createOscillator()
    osc.type = 'sine'
    osc.frequency.value = f
    osc.connect(gain)
    osc.start(now)
    osc.stop(now + seconds)
  })
}

// ── Ringtones you can choose from ──
const TONES = {
  classic: { name: 'Classic', every: 2400, play: () => { tone([880, 660], 0.35, 0.3); setTimeout(() => { try { tone([880, 660], 0.35, 0.3) } catch { /* ignore */ } }, 450) } },
  chime:   { name: 'Chime', every: 2800, play: () => { [659, 784, 988, 1319].forEach((f, k) => setTimeout(() => { try { tone([f], 0.5, 0.22) } catch { /* ignore */ } }, k * 170)) } },
  pulse:   { name: 'Pulse', every: 1800, play: () => { [0, 220, 440].forEach((d) => setTimeout(() => { try { tone([520, 780], 0.16, 0.28) } catch { /* ignore */ } }, d)) } },
  melody:  { name: 'Melody', every: 3600, play: () => { [523, 659, 784, 659, 523, 784, 1047].forEach((f, k) => setTimeout(() => { try { tone([f], 0.28, 0.22) } catch { /* ignore */ } }, k * 260)) } },
  retro:   { name: 'Retro phone', every: 2600, play: () => { for (let k = 0; k < 8; k++) setTimeout(() => { try { tone([k % 2 ? 1400 : 1100], 0.07, 0.2) } catch { /* ignore */ } }, k * 90) } },
}
export const RINGTONES = Object.entries(TONES).map(([id, t]) => ({ id, name: t.name }))

const KEY = 'amiko_ringtone'
const NAME_KEY = 'amiko_ringtone_custom_name'
export const getRingtoneId = () => { try { return localStorage.getItem(KEY) || 'classic' } catch { return 'classic' } }
export const getCustomRingtoneName = () => { try { return localStorage.getItem(NAME_KEY) || '' } catch { return '' } }
export const setRingtoneId = (id) => { try { localStorage.setItem(KEY, id) } catch { /* ignore */ } }

/** Saves a song from the phone as the ring. Returns false when the file is not usable. */
export const saveCustomRingtone = async (file) => {
  if (!file || !/^audio\//.test(file.type || 'audio/') || file.size > 20 * 1024 * 1024) return false
  await putBlob('ringtone:custom', file, { kind: 'ringtone' })
  try { localStorage.setItem(NAME_KEY, file.name.slice(0, 60)); localStorage.setItem(KEY, 'custom') } catch { /* ignore */ }
  return true
}
export const removeCustomRingtone = async () => {
  await delBlob('ringtone:custom')
  try { localStorage.removeItem(NAME_KEY); if (getRingtoneId() === 'custom') localStorage.setItem(KEY, 'classic') } catch { /* ignore */ }
}

let previewTimer = null
let musicEl = null
let musicUrl = null
const stopMusic = () => {
  if (musicEl) { try { musicEl.pause() } catch { /* ignore */ } musicEl = null }
  if (musicUrl) { URL.revokeObjectURL(musicUrl); musicUrl = null }
}
const playCustom = async () => {
  const rec = await getBlob('ringtone:custom')
  if (!rec?.blob) return false
  stopMusic()
  musicUrl = URL.createObjectURL(rec.blob)
  musicEl = new Audio(musicUrl)
  musicEl.loop = true
  musicEl.volume = 1
  try { await musicEl.play(); return true } catch { return false }
}


export const startRingtone = async () => {
  if (isRinging) return
  isRinging = true
  try {
    if (navigator.vibrate) navigator.vibrate([400, 200, 400])
    if (getRingtoneId() === 'custom' && await playCustom()) return
    const t = TONES[getRingtoneId()] || TONES.classic
    t.play()
    ringtoneInterval = setInterval(() => { try { t.play() } catch { /* ignore */ } }, t.every)
  } catch (err) {
    console.warn('Ringtone error:', err)
  }
}

export const stopRingtone = () => {
  isRinging = false
  if (ringtoneInterval) { clearInterval(ringtoneInterval); ringtoneInterval = null }
  stopMusic()
  if (navigator.vibrate) navigator.vibrate(0)
}

/** Plays a 4-second sample of a ringtone in Settings. */
export const previewRingtone = async (id) => {
  clearTimeout(previewTimer)
  stopMusic()
  try {
    if (id === 'custom') { if (!(await playCustom())) return false }
    else { getCtx(); (TONES[id] || TONES.classic).play() }
    previewTimer = setTimeout(stopMusic, 4000)
    return true
  } catch { return false }
}

// Calling someone: the soft "ringing…" tone the caller hears while waiting
const ringbackPattern = () => tone([440, 480], 1.1, 0.16)

export const startRingback = () => {
  if (isRingback) return
  isRingback = true
  try {
    ringbackPattern()
    ringbackInterval = setInterval(ringbackPattern, 4000)
  } catch (err) {
    console.warn('Ringback error:', err)
  }
}

export const stopRingback = () => {
  isRingback = false
  if (ringbackInterval) { clearInterval(ringbackInterval); ringbackInterval = null }
}
