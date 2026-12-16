import { auth } from './firebase.js'
import { apiBase } from '../utils/apiBase.js'

const KEY = (uid) => `teenz_ai_chat_${uid}`
export const loadAiChat = (uid) => { try { return JSON.parse(localStorage.getItem(KEY(uid)) || '[]') } catch { return [] } }
export const saveAiChat = (uid, list) => { try { localStorage.setItem(KEY(uid), JSON.stringify(list.slice(-40))) } catch { /* private mode */ } }
export const clearAiChat = (uid) => { try { localStorage.removeItem(KEY(uid)) } catch { /* ignore */ } }

/** messages: [{role:'user'|'assistant', content}] → { reply, left } */
export const askAmikoAI = async (messages) => {
  const t = await auth.currentUser.getIdToken()
  const res = await fetch(`${apiBase()}/api/ai`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` }, body: JSON.stringify({ messages }) })
  const data = await res.json().catch(() => ({}))
  if (res.status === 503 || data.error === 'not_configured') throw new Error('off')
  if (data.error === 'busy') throw new Error('busy')
  if (res.status === 429) throw new Error('limit')
  if (!res.ok) throw new Error(data.error || `Server error ${res.status}`)
  return data
}
