// Applies a wallpaper to a chat messages container AND works out whether it is bright or dark,
// so bubbles / dates / text can adapt automatically (container gets data-wp="light" | "dark").
const lumOf = (r, g, b) => {
  const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4) }
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}

const hexToRgb = (hex) => {
  let h = hex.replace('#', '')
  if (h.length === 3) h = h.split('').map((c) => c + c).join('')
  const n = parseInt(h.slice(0, 6), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

const luminanceOfCssColors = (value) => {
  const hexes = (value || '').match(/#[0-9a-fA-F]{3,8}\b/g) || []
  if (hexes.length === 0) return null
  const lums = hexes.map((h) => lumOf(...hexToRgb(h)))
  return lums.reduce((a, b) => a + b, 0) / lums.length
}

const luminanceOfImage = (url) => new Promise((resolve) => {
  const img = new Image()
  img.crossOrigin = 'anonymous'
  img.onload = () => {
    try {
      const c = document.createElement('canvas')
      c.width = 24; c.height = 24
      const ctx = c.getContext('2d', { willReadFrequently: true })
      ctx.drawImage(img, 0, 0, 24, 24)
      const d = ctx.getImageData(0, 0, 24, 24).data
      let total = 0
      for (let i = 0; i < d.length; i += 4) total += lumOf(d[i], d[i + 1], d[i + 2])
      resolve(total / (d.length / 4))
    } catch { resolve(null) }
  }
  img.onerror = () => resolve(null)
  img.src = url
})

const LIGHT_THRESHOLD = 0.3 // above this = bright wallpaper

export const applyWallpaper = (el, wallpaper) => {
  if (!el) return
  ;['background', 'background-image', 'background-size', 'background-position', 'background-repeat'].forEach((p) => el.style.removeProperty(p))
  const token = (el.__wpToken = (el.__wpToken || 0) + 1)
  const setMode = (lum) => {
    if (el.__wpToken !== token) return // a newer wallpaper was applied meanwhile
    // unknown brightness => "light" mode, because its solid dark bubbles are readable on ANY background
    el.setAttribute('data-wp', lum == null || lum > LIGHT_THRESHOLD ? 'light' : 'dark')
  }

  if (!wallpaper || wallpaper.id === 'default') { el.setAttribute('data-wp', 'dark'); return }

  if (wallpaper.type === 'image') {
    el.style.setProperty('background-image', `url("${wallpaper.value}")`, 'important')
    el.style.setProperty('background-size', 'cover', 'important')
    el.style.setProperty('background-position', 'center', 'important')
    el.style.setProperty('background-repeat', 'no-repeat', 'important')
    el.setAttribute('data-wp', 'light') // safe until the image has been measured
    luminanceOfImage(wallpaper.value).then(setMode)
  } else {
    el.style.setProperty('background', wallpaper.value, 'important')
    setMode(luminanceOfCssColors(wallpaper.value))
  }
}
