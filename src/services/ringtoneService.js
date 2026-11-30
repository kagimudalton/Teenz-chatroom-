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

// Incoming call: lively double ring, repeats
const ringPattern = () => {
  tone([880, 660], 0.35, 0.3)
  setTimeout(() => { try { tone([880, 660], 0.35, 0.3) } catch { /* ignore */ } }, 450)
}

export const startRingtone = () => {
  if (isRinging) return
  isRinging = true
  try {
    ringPattern()
    ringtoneInterval = setInterval(ringPattern, 2400)
    if (navigator.vibrate) navigator.vibrate([400, 200, 400])
  } catch (err) {
    console.warn('Ringtone error:', err)
  }
}

export const stopRingtone = () => {
  isRinging = false
  if (ringtoneInterval) { clearInterval(ringtoneInterval); ringtoneInterval = null }
  if (navigator.vibrate) navigator.vibrate(0)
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
