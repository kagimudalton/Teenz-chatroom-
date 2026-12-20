import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { putBlob, getBlob, delBlob } from './blobStore.js'
import { sendMediaMessage } from './chatService.js'
import { sendGroupMediaMessage } from './groupService.js'
import { checkImageNSFW } from './moderationService.js'

// Photos, videos and voice notes go into the chat straight away (like other apps).
// If there is no internet they wait here, saved on the phone, and are sent when the net is back.
const KEY = 'amiko_outbox'
let items = null // [{ id, scope, kind, type, name, mime, uid, ...target, state, pct }]
const previews = new Map()
const listeners = new Set()
let running = false
let timer = null

const load = () => {
  if (items) return items
  try { items = JSON.parse(localStorage.getItem(KEY) || '[]') } catch { items = [] }
  return items
}
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(items.map(({ pct, ...r }) => r))) } catch { /* ignore */ } }
const emit = () => { listeners.forEach((f) => { try { f() } catch { /* ignore */ } }) }

export const enqueueMedia = async (job, file) => {
  load()
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`
  await putBlob(`ob:${id}`, file, { kind: 'outbox' })
  try { previews.set(id, URL.createObjectURL(file)) } catch { /* ignore */ }
  items.push({ id, state: 'wait', name: file.name || 'file', mime: file.type || '', at: Date.now(), ...job })
  persist(); emit()
  flushOutbox()
  return id
}

const drop = async (it) => {
  items = items.filter((x) => x.id !== it.id)
  await delBlob(`ob:${it.id}`)
  const u = previews.get(it.id)
  if (u) { try { URL.revokeObjectURL(u) } catch { /* ignore */ } previews.delete(it.id) }
  persist(); emit()
}

const sendOne = async (it) => {
  const rec = await getBlob(`ob:${it.id}`)
  if (!rec?.blob) { await drop(it); return }
  const file = new File([rec.blob], it.name, { type: it.mime || rec.blob.type })
  if (it.type === 'image' && it.unchecked) {
    try { const { flagged } = await checkImageNSFW(file); if (flagged) { toast.error("A photo was not sent — it looks like it may contain explicit content."); await drop(it); return } } catch { /* no check possible: send */ }
  }
  it.state = 'sending'; it.pct = 0; emit()
  if (it.scope === 'dm') {
    await sendMediaMessage(it.convId, it.uid, it.receiverId, file, it.type, (p) => { it.pct = p; emit() }, it.reply || null, it.disappearing || null, !!it.viewOnce)
  } else {
    await sendGroupMediaMessage(it.groupId, it.uid, it.senderName || 'User', file, it.type, it.disappearing || null)
  }
  await drop(it)
}

export const flushOutbox = async () => {
  load()
  if (running) return
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return
  running = true
  try {
    for (const it of [...items]) {
      if (!items.includes(it)) continue
      try { await sendOne(it) }
      catch (e) {
        const m = e?.message || ''
        if (/too big|explicit|limit/i.test(m)) { toast.error(m); await drop(it) }
        else { it.state = 'wait'; it.err = m.slice(0, 120); emit(); break }
      }
    }
  } finally { running = false; schedule() }
}

const schedule = () => {
  clearTimeout(timer)
  if (items?.length) timer = setTimeout(flushOutbox, 15000)
}

let started = false
export const startOutbox = () => {
  load()
  if (started) return
  started = true
  window.addEventListener('online', () => flushOutbox())
  document.addEventListener('visibilitychange', () => { if (!document.hidden) flushOutbox() })
  flushOutbox()
}

/** Items waiting in one chat, with a picture/video address to show right away. */
export const useOutbox = (scopeId) => {
  const [, tick] = useState(0)
  useEffect(() => {
    const f = () => tick((n) => n + 1)
    listeners.add(f)
    return () => { listeners.delete(f) }
  }, [])
  const mine = load().filter((x) => x.scope === 'dm' ? x.convId === scopeId : x.groupId === scopeId)
  // after a restart the preview addresses are gone: rebuild them from the saved file
  useEffect(() => {
    mine.forEach((it) => {
      if (previews.has(it.id)) return
      getBlob(`ob:${it.id}`).then((r) => { if (r?.blob && !previews.has(it.id)) { previews.set(it.id, URL.createObjectURL(r.blob)); tick((n) => n + 1) } })
    })
  }, [mine.map((x) => x.id).join(',')]) // eslint-disable-line react-hooks/exhaustive-deps
  return mine.map((it) => ({ ...it, preview: previews.get(it.id) || null }))
}

export const cancelOutboxItem = (id) => { const it = load().find((x) => x.id === id); if (it && it.state !== 'sending') return drop(it) }

export const PendingMedia = ({ it }) => {
  const label = it.err && it.state !== 'sending' && navigator.onLine !== false ? `Could not send: ${it.err}` : it.state === 'sending' ? `Sending… ${it.pct || 0}%` : (navigator.onLine === false ? 'Waiting for network…' : 'Waiting to send…')
  return (
    <div className="msg-bubble-wrap mine pending-media">
      <div className={`msg-bubble mine ${it.type}`}>
        {it.type === 'image' && (it.preview ? <img src={it.preview} alt="" className="msg-image" /> : <div className="msg-media-loading" style={{ padding: '28px 18px' }}>🖼️ Photo</div>)}
        {it.type === 'video' && (it.preview ? <video src={it.preview} className="msg-video" muted playsInline preload="metadata" /> : <div className="msg-media-loading" style={{ padding: '28px 18px' }}>🎬 Video</div>)}
        {it.type === 'audio' && <div className="msg-media-loading" style={{ padding: '14px 18px' }}>🎙️ Voice message</div>}
        <div className="pending-tag"><span>{it.state === 'sending' ? '⬆️' : '🕓'}</span> {label}
          {it.state !== 'sending' && <button type="button" onClick={() => cancelOutboxItem(it.id)}>Cancel</button>}</div>
      </div>
    </div>
  )
}
