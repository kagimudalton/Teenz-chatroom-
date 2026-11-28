// True inside the installed Android app (Capacitor) or the Windows desktop app.
export const isNativeApp = () => !!(typeof window !== 'undefined' && (window.Capacitor?.isNativePlatform?.() || window.teenzDesktop))
