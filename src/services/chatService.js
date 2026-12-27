import { notifyPush } from './pushService.js'
import { collection, doc, addDoc, setDoc, getDoc, getDocs, updateDoc, deleteDoc, query, where, orderBy, limit, onSnapshot, serverTimestamp, writeBatch, arrayUnion, arrayRemove, increment } from 'firebase/firestore'
import { db } from './firebase.js'
import { uploadToCloudinary } from './cloudinaryService.js'
import { logEvent } from './analyticsService.js'
import { encryptForPeer, decryptMessage, readPayload, PEER_NO_E2EE, plainFallbackAllowed, ENC_STUB, encryptAndUploadFile, loadMedia, seedMedia } from './e2eeService.js'
import { generateConversationId } from '../utils/helpers.js'

export const logCallMessage = async (conversationId, callerId, receiverId, callType, callStatus, durationSeconds = null) => {
  const statusText = {
    completed: 'Call ended',
    missed: 'Missed call',
    declined: 'Call declined',
    cancelled: 'Call cancelled',
  }[callStatus] || 'Call ended'

  const text = durationSeconds
    ? `${statusText} • ${Math.floor(durationSeconds / 60)}:${String(durationSeconds % 60).padStart(2, '0')}`
    : statusText

  return sendMessage(conversationId, {
    senderId: callerId,
    receiverId,
    type: 'call',
    text,
    mediaURL: null,
    callType,
    callStatus,
  })
}

export const pinMessage = async (conversationId, message) => {
  await updateDoc(doc(db, 'conversations', conversationId), {
    pinnedMessage: {
      messageId: message.messageId || message.id,
      text: message.encrypted ? '🔒 Message' : message.text,
      type: message.type,
      senderId: message.senderId,
    },
  })
}

export const unpinMessage = async (conversationId) => {
  await updateDoc(doc(db, 'conversations', conversationId), { pinnedMessage: null })
}

export const setConversationMuted = async (conversationId, userId, muted) => {
  await updateDoc(doc(db, 'conversations', conversationId), {
    [`mutedFor.${userId}`]: muted,
  })
}

export const clearChatHistory = async (conversationId, userId) => {
  const snap = await getDocs(collection(db, 'conversations', conversationId, 'messages'))
  if (snap.empty) return
  const docs = snap.docs
  const CHUNK_SIZE = 400
  for (let i = 0; i < docs.length; i += CHUNK_SIZE) {
    const batch = writeBatch(db)
    docs.slice(i, i + CHUNK_SIZE).forEach((d) => batch.update(d.ref, { deletedFor: arrayUnion(userId) }))
    await batch.commit()
  }
}

export const archiveConversation = async (conversationId, userId) => {
  await updateDoc(doc(db, 'conversations', conversationId), { archivedFor: arrayUnion(userId) })
}

export const unarchiveConversation = async (conversationId, userId) => {
  await updateDoc(doc(db, 'conversations', conversationId), { archivedFor: arrayRemove(userId) })
}

export const setDisappearingDuration = async (conversationId, durationMs) => {
  await updateDoc(doc(db, 'conversations', conversationId), { disappearingDuration: durationMs })
}

export const getOrCreateConversation = async (uid1, uid2) => {
  const conversationId = generateConversationId(uid1, uid2)
  const convRef = doc(db, 'conversations', conversationId)
  const convSnap = await getDoc(convRef)
  if (!convSnap.exists()) {
    await setDoc(convRef, { conversationId, participants: [uid1, uid2], createdAt: serverTimestamp(), lastMessage: null, lastMessageAt: serverTimestamp(), unreadCount: { [uid1]: 0, [uid2]: 0 } })
  }
  return conversationId
}

/** Starting a chat with a stranger (e.g. from Discover): it arrives as a request they can accept or decline. */
export const getOrCreateRequestConversation = async (uid1, uid2) => {
  const conversationId = generateConversationId(uid1, uid2)
  const convRef = doc(db, 'conversations', conversationId)
  const convSnap = await getDoc(convRef)
  if (!convSnap.exists()) {
    await setDoc(convRef, { conversationId, participants: [uid1, uid2], pending: true, requestFrom: uid1, requestSent: false, createdAt: serverTimestamp(), lastMessage: null, lastMessageAt: serverTimestamp(), unreadCount: { [uid1]: 0, [uid2]: 0 } })
  }
  return conversationId
}

export const acceptRequest = (conversationId) => updateDoc(doc(db, 'conversations', conversationId), { pending: false })
export const declineRequest = (conversationId) => deleteDoc(doc(db, 'conversations', conversationId))

const UPDATE_MSG = 'This person needs the latest version of Amiko to receive private messages. Ask them to update the app so your chats stay private and encrypted.'

// Locks a payload for the other person. Returns null when they have not updated yet AND the roll-out window is open
// (the caller then sends it unencrypted and marks it). Otherwise throws a plain-language error.
const tryLock = async (conversationId, senderId, receiverId, payload) => {
  try {
    return await encryptForPeer(conversationId, senderId, receiverId, payload)
  } catch (e) {
    if (e.message === PEER_NO_E2EE) { if (plainFallbackAllowed()) return null; throw new Error(UPDATE_MSG) }
    if (e.message === 'SELF_NOT_READY') throw new Error('Private chats are still setting up on this device. Try again in a moment.')
    if (e.message === 'KEYS_UNAVAILABLE') throw new Error("Can't check this person's privacy keys without internet yet. Connect once and try again.")
    throw new Error('Could not encrypt this message, so it was not sent.')
  }
}

export const sendTextMessage = async (conversationId, senderId, receiverId, text, replyingTo = null, disappearingDuration = null, unlockAt = null) => {
  if (!text.trim()) throw new Error('Message cannot be empty.')
  if (text.length > 2000) throw new Error('Message too long.')
  const clean = text.trim()
  const enc = await tryLock(conversationId, senderId, receiverId, { text: clean, replyText: replyingTo?.type === 'text' ? (replyingTo.text || '') : null })
  if (!enc) return sendMessage(conversationId, { senderId, receiverId, type: 'text', text: clean, enc: null, unencrypted: true, mediaURL: null, replyTo: buildReplyTo(replyingTo), disappearingDuration, unlockAt })
  return sendMessage(conversationId, { senderId, receiverId, type: 'text', text: null, enc, mediaURL: null, replyTo: buildReplyTo(replyingTo, true), disappearingDuration, unlockAt })
}

const MAX_BYTES = { image: 25 * 1024 * 1024, audio: 25 * 1024 * 1024, video: 64 * 1024 * 1024 }

export const sendMediaMessage = async (conversationId, senderId, receiverId, file, type, onProgress, replyingTo = null, disappearingDuration = null, viewOnce = false) => {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error("You're offline. Photos, videos and voice notes can be sent once you're back online.")
  const vo = !!viewOnce && (type === 'image' || type === 'video')
  const preflight = await tryLock(conversationId, senderId, receiverId, { check: 1 }) // fail early, before uploading anything
  if (!preflight) {
    // the other person has not updated yet: send it the old way, clearly marked as not private
    const mediaURL = await uploadToCloudinary(file, type, onProgress)
    return sendMessage(conversationId, { senderId, receiverId, type, text: null, mediaURL, enc: null, unencrypted: true, replyTo: buildReplyTo(replyingTo), disappearingDuration, viewOnce: vo })
  }
  if (file.size > (MAX_BYTES[type] || MAX_BYTES.image)) throw new Error(`This ${type} is too big for a private chat (limit ${Math.round((MAX_BYTES[type] || MAX_BYTES.image) / 1048576)} MB).`)
  let media
  try { media = await encryptAndUploadFile(file, onProgress) }
  catch (e) { throw new Error(/format|resource|allowed/i.test(e.message || '') ? `The file host refused the private upload. Allow raw uploads for the Cloudinary preset. (${String(e.message || '').slice(0, 110)})` : `Could not upload the private file (${String(e.message || 'unknown').slice(0, 90)}). Check your connection and try again.`) }
  const enc = await tryLock(conversationId, senderId, receiverId, { media, replyText: replyingTo?.type === 'text' ? (replyingTo.text || '') : null })
  const sent = await sendMessage(conversationId, { senderId, receiverId, type, text: null, mediaURL: null, enc, replyTo: buildReplyTo(replyingTo, true), disappearingDuration, viewOnce: vo })
  if (!viewOnce) { try { seedMedia(sent.messageId, URL.createObjectURL(file)) } catch { /* ignore */ } }
  return sent
}

export const sendStickerMessage = async (conversationId, senderId, receiverId, stickerId, disappearingDuration = null) => {
  const enc = await tryLock(conversationId, senderId, receiverId, { stickerId })
  if (!enc) return sendMessage(conversationId, { senderId, receiverId, type: 'sticker', text: null, mediaURL: null, enc: null, unencrypted: true, stickerId, disappearingDuration })
  return sendMessage(conversationId, { senderId, receiverId, type: 'sticker', text: null, mediaURL: null, enc, stickerId: null, disappearingDuration })
}

const buildReplyTo = (originalMsg, hideText = false) => {
  if (!originalMsg) return null
  return {
    messageId: originalMsg.messageId || originalMsg.id || null,
    senderId: originalMsg.senderId || null,
    type: originalMsg.type || 'text',
    text: originalMsg.type === 'text' && !hideText ? (originalMsg.text || '') : null,
  }
}

const sendMessage = async (conversationId, messageData) => {
  const batch = writeBatch(db)
  const messagesRef = collection(db, 'conversations', conversationId, 'messages')
  const msgRef = doc(messagesRef)
  const expiresAt = messageData.disappearingDuration ? Date.now() + messageData.disappearingDuration : null
  const message = { messageId: msgRef.id, conversationId, senderId: messageData.senderId, receiverId: messageData.receiverId, type: messageData.type, text: messageData.enc && messageData.type === 'text' ? ENC_STUB : messageData.text, mediaURL: messageData.mediaURL, enc: messageData.enc || null, unencrypted: !!messageData.unencrypted, stickerId: messageData.stickerId || null, callType: messageData.callType || null, callStatus: messageData.callStatus || null, replyTo: messageData.replyTo || null, viewOnce: !!messageData.viewOnce, viewOnceOpened: false, unlockAt: messageData.unlockAt || null, status: 'sent', createdAt: serverTimestamp(), expiresAt, deletedFor: [] }
  batch.set(msgRef, message)
  const convRef = doc(db, 'conversations', conversationId)
  // message requests: the requester gets ONE message until accepted; a reply from the other person accepts it
  const cur = (await getDoc(convRef)).data() || {}
  const requestUpdate = {}
  if (cur.pending) {
    if (cur.requestFrom === messageData.senderId) requestUpdate.requestSent = true
    else requestUpdate.pending = false
  }
  batch.update(convRef, { ...requestUpdate, lastMessage: messageData.unlockAt ? { enc: null, text: '🎁 Time capsule', type: 'capsule', unlockAt: messageData.unlockAt, senderId: messageData.senderId } : { enc: messageData.type === 'text' ? (messageData.enc || null) : null, text: messageData.type === 'text' ? (messageData.enc ? '🔒 Message' : messageData.text) : `📎 ${messageData.type}`, type: messageData.type, senderId: messageData.senderId }, lastMessageAt: serverTimestamp(), [`unreadCount.${messageData.receiverId}`]: increment(1) })
  // offline: the message already shows in the chat (with a clock) and goes out by itself later, so do not wait for the server
  const committed = batch.commit()
  if (typeof navigator !== 'undefined' && navigator.onLine === false) committed.catch((e) => console.warn('queued message failed', e))
  else await committed
  logEvent('message_sent', { type: messageData.type })
  if (messageData.type !== 'call') notifyPush({ type: 'message', conversationId, toUid: messageData.receiverId, kind: messageData.unlockAt ? 'capsule' : messageData.type, text: messageData.enc || messageData.unlockAt ? undefined : messageData.text, enc: messageData.enc && messageData.type === 'text' && !messageData.unlockAt ? messageData.enc : undefined })
  return message
}

// Receiver opened a view-once message: mark it and wipe the media link so it can't be opened again.
export const openViewOnceMessage = async (conversationId, messageId) => {
  await updateDoc(doc(db, 'conversations', conversationId, 'messages', messageId), { viewOnceOpened: true, mediaURL: null, enc: null })
}

export const markMessagesAsDelivered = async (conversationId, currentUserId) => {
  try {
    const q = query(collection(db, 'conversations', conversationId, 'messages'), where('receiverId', '==', currentUserId), where('status', '==', 'sent'))
    const snap = await getDocs(q)
    if (snap.empty) return
    const batch = writeBatch(db)
    snap.docs.forEach((d) => batch.update(d.ref, { status: 'delivered' }))
    await batch.commit()
  } catch (err) {
    console.warn('markMessagesAsDelivered failed:', err)
  }
}

export const markMessagesAsRead = async (conversationId, currentUserId) => {
  try {
    const q = query(collection(db, 'conversations', conversationId, 'messages'), where('receiverId', '==', currentUserId), where('status', '!=', 'read'))
    const snap = await getDocs(q)
    if (snap.empty) return
    const batch = writeBatch(db)
    snap.docs.forEach((d) => batch.update(d.ref, { status: 'read' }))
    batch.update(doc(db, 'conversations', conversationId), { [`unreadCount.${currentUserId}`]: 0 })
    await batch.commit()
  } catch (err) {
    console.warn('markMessagesAsRead failed:', err)
  }
}

export const subscribeToMessages = (conversationId, viewerId, callback, messageLimit = 50) => {
  const q = query(collection(db, 'conversations', conversationId, 'messages'), orderBy('createdAt', 'asc'), limit(messageLimit))
  let seq = 0
  return onSnapshot(q, async (snapshot) => {
    const mine = ++seq
    const now = Date.now()
    const raw = snapshot.docs
      .map((d) => ({ ...d.data(), id: d.id, ...(d.metadata.hasPendingWrites ? { status: 'sending' } : {}) }))
      .filter((msg) => !msg.expiresAt || msg.expiresAt > now)
      .filter((msg) => !(msg.deletedFor || []).includes(viewerId))
    const messages = await Promise.all(raw.map((m) => decryptMessage(m, viewerId)))
    if (mine !== seq) return
    let current = messages
    callback(current)
    // private photos and voice notes download and unlock in the background; videos wait until you tap them
    messages.filter((m) => m.media && !m.mediaURL && !m.viewOnce && (m.type === 'image' || m.type === 'audio')).forEach((m) => {
      loadMedia(m).then((url) => {
        if (mine !== seq) return
        current = current.map((x) => (x.id === m.id ? { ...x, mediaURL: url } : x))
        callback(current)
      }).catch(() => {})
    })
  }, (err) => { console.warn('Messages listener error:', err) })
}

// Private messages: this phone unlocks the newest message so the chat list and alerts show real text.
const withPreview = async (conv, uid) => {
  const lm = conv.lastMessage
  if (!lm?.enc) return conv
  try {
    const p = await readPayload({ enc: lm.enc, senderId: lm.senderId, conversationId: conv.id }, uid)
    return { ...conv, lastMessage: { ...lm, text: p.text, encrypted: true } }
  } catch { return conv }
}

export const subscribeToConversations = (userId, callback) => {
  const q = query(
    collection(db, 'conversations'),
    where('participants', 'array-contains', userId),
    orderBy('lastMessageAt', 'desc')
  )
  return onSnapshot(q, async (snapshot) => {
    try {
      const conversations = await Promise.all(
        snapshot.docs.map(async (d) => {
          const conv = d.data()
          const otherUserId = conv.participants.find((p) => p !== userId)
          if (!otherUserId) return null
          try {
            const otherUserSnap = await getDoc(doc(db, 'users', otherUserId))
            return await withPreview({ ...conv, id: d.id, otherUser: otherUserSnap.exists() ? { ...otherUserSnap.data(), uid: otherUserId } : { uid: otherUserId, username: 'Unknown' } }, userId)
          } catch {
            return await withPreview({ ...conv, id: d.id, otherUser: { uid: otherUserId, username: 'Unknown' } }, userId)
          }
        })
      )
      callback(conversations.filter(Boolean))
    } catch (err) {
      console.warn('Conversations listener error:', err)
      callback([])
    }
  }, (err) => {
    console.warn('Conversations snapshot error:', err)
    callback([])
  })
}

export const deleteMessageForUser = async (conversationId, messageId, userId) => {
  await updateDoc(doc(db, 'conversations', conversationId, 'messages', messageId), { deletedFor: arrayUnion(userId) })
}

export const deleteMessageForEveryone = async (conversationId, messageId, senderId, createdAt = null) => {
  if (createdAt) {
    const sentTime = createdAt?.toDate ? createdAt.toDate().getTime() : new Date(createdAt).getTime()
    if (Date.now() - sentTime > EDIT_WINDOW_MS) {
      throw new Error('This message is too old to delete for everyone (15 minute limit).')
    }
  }
  await updateDoc(doc(db, 'conversations', conversationId, 'messages', messageId), {
    deletedForEveryone: true,
    text: null,
    mediaURL: null,
    stickerId: null,
  })
}

export const EDIT_WINDOW_MS = 15 * 60 * 1000

export const editMessage = async (conversationId, messageId, newText, createdAt = null) => {
  if (createdAt) {
    const sentTime = createdAt?.toDate ? createdAt.toDate().getTime() : new Date(createdAt).getTime()
    if (Date.now() - sentTime > EDIT_WINDOW_MS) {
      throw new Error('This message is too old to edit (15 minute limit).')
    }
  }
  const msgRef = doc(db, 'conversations', conversationId, 'messages', messageId)
  const cur = (await getDoc(msgRef)).data() || {}
  if (cur.enc) {
    const old = await readPayload({ ...cur, conversationId }, cur.senderId)
    const enc = await encryptForPeer(conversationId, cur.senderId, cur.receiverId, { text: newText, replyText: old.replyText ?? null })
    await updateDoc(msgRef, { enc, text: ENC_STUB, edited: true, editedAt: serverTimestamp() })
    return
  }
  await updateDoc(msgRef, { text: newText, edited: true, editedAt: serverTimestamp() })
}

export const addReaction = async (conversationId, messageId, userId, emoji) => {
  const msgRef = doc(db, 'conversations', conversationId, 'messages', messageId)
  const snap = await getDoc(msgRef)
  if (!snap.exists()) return
  const reactions = snap.data().reactions || {}
  const emojiReactions = reactions[emoji] || []
  let updated
  if (emojiReactions.includes(userId)) {
    updated = { ...reactions, [emoji]: emojiReactions.filter(id => id !== userId) }
  } else {
    updated = { ...reactions, [emoji]: [...emojiReactions, userId] }
  }
  Object.keys(updated).forEach(k => { if (updated[k].length === 0) delete updated[k] })
  await updateDoc(msgRef, { reactions: updated })
}

export const forwardMessage = async (conversationId, senderId, receiverId, originalMsg) => {
  if (originalMsg.type === 'text') return sendTextMessage(conversationId, senderId, receiverId, originalMsg.text || '')
  if (originalMsg.type === 'sticker') return sendStickerMessage(conversationId, senderId, receiverId, originalMsg.stickerId)
  if (originalMsg.type === 'image' || originalMsg.type === 'video' || originalMsg.type === 'audio') {
    const url = originalMsg.mediaURL || (originalMsg.media ? await loadMedia(originalMsg) : null)
    if (!url) throw new Error('This file is not available to forward.')
    const blob = await (await fetch(url)).blob()
    const file = new File([blob], `forwarded_${Date.now()}`, { type: originalMsg.media?.mime || blob.type })
    return sendMediaMessage(conversationId, senderId, receiverId, file, originalMsg.type)
  }
  throw new Error('This kind of message cannot be forwarded.')
}

export const setTypingStatus = async (conversationId, userId, isTyping) => {
  const convRef = doc(db, 'conversations', conversationId)
  await updateDoc(convRef, {
    [`typing.${userId}`]: isTyping,
  })
}

export const subscribeToTyping = (conversationId, callback) => {
  return onSnapshot(doc(db, 'conversations', conversationId), (snap) => {
    if (snap.exists()) {
      callback(snap.data().typing || {})
    }
  })
}
