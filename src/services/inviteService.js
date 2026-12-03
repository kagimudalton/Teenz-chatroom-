import { getNativePlugin, isNativeApp } from '../utils/platform.js'

const SITE = 'https://teenz-chatroom.vercel.app'
const KEY = 'teenz_invite'

export const inviteLink = (username) => `${SITE}/u/${encodeURIComponent(username || '')}`

/** Run once at startup: remember who invited this person (from /u/name or ?invite=name), then clean the address. */
export const captureInvite = () => {
  try {
    const m = window.location.pathname.match(/^\/u\/([^/]+)/)
    const q = new URLSearchParams(window.location.search).get('invite')
    const name = m ? decodeURIComponent(m[1]) : q
    if (name) {
      localStorage.setItem(KEY, name)
      window.history.replaceState({}, '', '/')
    }
  } catch { /* ignore */ }
}

export const takeInvite = () => { try { return localStorage.getItem(KEY) } catch { return null } }
export const clearInvite = () => { try { localStorage.removeItem(KEY) } catch { /* ignore */ } }

export const shareInvite = async (username) => {
  const url = inviteLink(username)
  const text = `Chat with me on Teenz! 💬 ${url}`
  try {
    if (navigator.share) { await navigator.share({ title: 'Join me on Teenz', text, url }); return 'shared' }
  } catch (e) { if (e?.name === 'AbortError') return 'cancelled' }
  try { await navigator.clipboard.writeText(url); return 'copied' } catch { return 'failed' }
}

const remember = (url) => {
  try {
    const m = new URL(url).pathname.match(/^\/u\/([^/]+)/)
    if (!m) return
    localStorage.setItem(KEY, decodeURIComponent(m[1]))
    window.dispatchEvent(new Event('teenz-invite'))
  } catch { /* ignore */ }
}

/** In the installed Android app: invite links tapped anywhere open the app and land here. */
export const listenForAppLinks = () => {
  if (!isNativeApp()) return
  const App = getNativePlugin('App')
  if (!App) return
  try {
    App.addListener?.('appUrlOpen', (e) => remember(e?.url || ''))
    App.getLaunchUrl?.().then((r) => r?.url && remember(r.url)).catch(() => {})
  } catch { /* ignore */ }
}
