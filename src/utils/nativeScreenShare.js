import { getNativePlugin } from './platform.js'

/**
 * Android screen sharing: the phone sends small screenshots, we draw them on a canvas and
 * turn the canvas into a video stream that the call can send. Resolves with { stream, stop }.
 */
export const startNativeShare = async (onEnded) => {
  const P = getNativePlugin('ScreenShare')
  if (!P) throw new Error('Screen sharing is not available in this version of the app')

  const canvas = document.createElement('canvas')
  canvas.width = 720; canvas.height = 1280
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, canvas.width, canvas.height)
  const stream = canvas.captureStream(10)

  const img = new Image()
  let busy = false
  const frameSub = await P.addListener('frame', ({ data }) => {
    if (busy) return
    busy = true
    img.onload = () => {
      if (canvas.width !== img.naturalWidth || canvas.height !== img.naturalHeight) { canvas.width = img.naturalWidth; canvas.height = img.naturalHeight }
      ctx.drawImage(img, 0, 0)
      busy = false
    }
    img.onerror = () => { busy = false }
    img.src = `data:image/jpeg;base64,${data}`
  })
  let ended = false
  const stoppedSub = await P.addListener('stopped', () => { if (!ended) { ended = true; cleanup(); onEnded?.() } })

  const cleanup = () => { frameSub?.remove?.(); stoppedSub?.remove?.(); stream.getTracks().forEach((t) => t.stop()) }

  try {
    await P.start()
  } catch (e) {
    cleanup()
    throw new Error(e?.message === 'cancelled' ? 'cancelled' : 'Could not start screen sharing')
  }

  return {
    stream,
    stop: async () => { ended = true; cleanup(); try { await P.stop() } catch { /* already stopped */ } },
  }
}
