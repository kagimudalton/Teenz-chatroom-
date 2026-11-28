// Applies a wallpaper to a chat messages container.
// Uses setProperty(..., "important") so it always beats stylesheet rules.
export const applyWallpaper = (el, wallpaper) => {
  if (!el) return
  const clear = () => {
    ;['background', 'background-image', 'background-size', 'background-position', 'background-repeat'].forEach((p) => el.style.removeProperty(p))
  }
  clear()
  if (!wallpaper || wallpaper.id === 'default') return
  if (wallpaper.type === 'image') {
    el.style.setProperty('background-image', `url("${wallpaper.value}")`, 'important')
    el.style.setProperty('background-size', 'cover', 'important')
    el.style.setProperty('background-position', 'center', 'important')
    el.style.setProperty('background-repeat', 'no-repeat', 'important')
  } else {
    el.style.setProperty('background', wallpaper.value, 'important')
  }
}
