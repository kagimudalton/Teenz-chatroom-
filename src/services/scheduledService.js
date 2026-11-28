import { collection, doc, addDoc, deleteDoc, getDoc, setDoc, onSnapshot, query, orderBy, runTransaction, serverTimestamp } from 'firebase/firestore'
import { db } from './firebase.js'
import { sendTextMessage } from './chatService.js'

const colFor = (uid) => collection(db, 'users', uid, 'scheduled')

export const scheduleMessage = async (uid, { conversationId, receiverId, text, sendAt }) => {
  if (!text?.trim()) throw new Error('Type a message first.')
  if (sendAt <= Date.now() + 5000) throw new Error('Pick a time in the future.')
  await addDoc(colFor(uid), { conversationId, receiverId, text: text.trim(), sendAt, createdAt: serverTimestamp() })
}

export const cancelScheduled = (uid, id) => deleteDoc(doc(db, 'users', uid, 'scheduled', id))

export const subscribeToScheduled = (uid, callback) =>
  onSnapshot(query(colFor(uid), orderBy('sendAt', 'asc')), (snap) => {
    callback(snap.docs.map((d) => ({ id: d.id, ...d.data() })))
  }, (err) => { console.warn('Scheduled listener error:', err); callback([]) })

// Claims (deletes) the doc in a transaction so two open tabs can't both send it, then sends.
export const dispatchScheduled = async (uid, item) => {
  const ref = doc(db, 'users', uid, 'scheduled', item.id)
  const claimed = await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref)
    if (!snap.exists()) return false
    tx.delete(ref)
    return true
  })
  if (!claimed) return
  try {
    await sendTextMessage(item.conversationId, uid, item.receiverId, item.text)
  } catch (err) {
    // put it back, marked failed, so the user can see/cancel it
    await setDoc(ref, { conversationId: item.conversationId, receiverId: item.receiverId, text: item.text, sendAt: item.sendAt, failed: true, createdAt: serverTimestamp() })
    throw err
  }
}
