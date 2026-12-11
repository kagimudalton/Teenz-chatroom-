import { isNativeApp } from './platform.js'
// Where the phone app finds the server (notifications, announcements, delete account).
// If the default address cannot be reached on a phone, it can be changed in Settings > Fix notifications without a new build.
const KEY = 'teenz_api_base'
export const DEFAULT_API = 'https://teenz-chatroom.vercel.app'
export const apiBase = () => {
  try { const v = localStorage.getItem(KEY); if (v) return v } catch { /* ignore */ }
  return import.meta.env.VITE_PUSH_API_BASE || (isNativeApp() ? DEFAULT_API : '')
}
export const setApiBase = (v) => { try { const c = String(v || '').trim().replace(/\/+$/, ''); if (!c) localStorage.removeItem(KEY); else localStorage.setItem(KEY, c) } catch { /* ignore */ } }
