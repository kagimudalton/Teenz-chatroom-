import { useEffect } from 'react'
import { isNativeApp } from '../utils/platform.js'

// Makes the phone's Back button behave like WhatsApp: close the top thing, go back a screen,
// and only at the very top minimise the app. handlerRef.current() must return true if it handled the press.
export const useAndroidBack = (handlerRef) => {
  useEffect(() => {
    if (!isNativeApp()) return
    const AppPlugin = window.Capacitor?.Plugins?.App
    if (AppPlugin?.addListener) {
      const pending = AppPlugin.addListener('backButton', () => {
        const consumed = handlerRef.current?.()
        if (!consumed) {
          if (AppPlugin.minimizeApp) AppPlugin.minimizeApp()
          else if (AppPlugin.exitApp) AppPlugin.exitApp()
        }
      })
      return () => { Promise.resolve(pending).then((h) => h?.remove?.()).catch(() => {}) }
    }
    // Fallback: use a history entry so Back fires "popstate" instead of closing the app
    window.history.pushState({ teenzBack: true }, '')
    const onPop = () => {
      if (handlerRef.current?.()) window.history.pushState({ teenzBack: true }, '')
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [handlerRef])
}
