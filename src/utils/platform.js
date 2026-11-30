// True inside the installed Android app (Capacitor) or the Windows desktop app.
export const isNativeApp = () => !!(typeof window !== 'undefined' && (window.Capacitor?.isNativePlatform?.() || window.teenzDesktop))

// Finds a native Capacitor plugin by name (works whether or not its JS wrapper is bundled).
export const getNativePlugin = (name) => {
  const c = typeof window !== 'undefined' ? window.Capacitor : null
  if (!c) return null
  return c.Plugins?.[name] || (c.registerPlugin ? c.registerPlugin(name) : null)
}
