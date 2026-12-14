import { useEffect, useRef, useState } from 'react'
import { doc, onSnapshot } from 'firebase/firestore'
import { db } from '../services/firebase.js'

/**
 * What the connection is doing, like WhatsApp's top strip:
 *  'offline'    the phone has no network            -> "Waiting for network…"
 *  'connecting' network is back, server not reached -> "Connecting…"
 *  'checking'   just reconnected, catching up       -> "Checking for new messages…" (a couple of seconds)
 *  'ok'         nothing to show
 */
export const useConnection = (uid) => {
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine)
  const [synced, setSynced] = useState(true)
  const [checking, setChecking] = useState(false)
  const wasDown = useRef(false)
  const timer = useRef(null)

  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false)
    window.addEventListener('online', on); window.addEventListener('offline', off)
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off) }
  }, [])

  // my own profile document, listened to with metadata: "from cache" means the server has not answered
  useEffect(() => {
    if (!uid) return undefined
    return onSnapshot(doc(db, 'users', uid), { includeMetadataChanges: true }, (s) => setSynced(!s.metadata.fromCache), () => setSynced(false))
  }, [uid])

  const down = !online || !synced
  useEffect(() => {
    if (down) { wasDown.current = true; setChecking(false); clearTimeout(timer.current); return }
    if (wasDown.current) {
      wasDown.current = false
      setChecking(true)
      clearTimeout(timer.current)
      timer.current = setTimeout(() => setChecking(false), 2500)
    }
  }, [down])
  useEffect(() => () => clearTimeout(timer.current), [])

  if (!online) return 'offline'
  if (!synced) return 'connecting'
  return checking ? 'checking' : 'ok'
}
