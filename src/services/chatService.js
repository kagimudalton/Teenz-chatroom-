import { notifyPush } from './pushService.js'
import { collection, doc, addDoc, setDoc, getDoc, getDocs, updateDoc, deleteDoc, query, where, orderBy, limit, onSnapshot, serverTimestamp, writeBatch, arrayUnion, arrayRemove, increment } from 'firebase/firestore'
import { db } from './firebase.js'
import { uploadToCloudinary } from './cloudinaryService.js'
import { logEvent } from './analyticsService.js'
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
      text: message.text,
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

export const sendTextMessage = async (conversationId, senderId, receiverId, text, replyingTo = null, disappearingDuration = null) => {
  if (!text.trim()) throw new Error('Message cannot be empty.')
  if (text.length > 2000) throw new Error('Message too long.')
  return sendMessage(conversationId, { senderId, receiverId, type: 'text', text: text.trim(), mediaURL: null, replyTo: buildReplyTo(replyingTo), disappearingDuration })
}

export const sendMediaMessage = async (conversationId, senderId, receiverId, file, type, onProgress, replyingTo = null, disappearingDuration = null, viewOnce = false) => {
  const mediaURL = await uploadToCloudinary(file, type, onProgress)
  return sendMessage(conversationId, { senderId, receiverId, type, text: null, mediaURL, replyTo: buildReplyTo(replyingTo), disappearingDuration, viewOnce: !!viewOnce && (type === 'image' || type === 'video') })
}

export const sendStickerMessage = async (conversationId, senderId, receiverId, stickerId, disappearingDuration = null) => {
  return sendMessage(conversationId, { senderId, receiverId, type: 'sticker', text: null, mediaURL: null, stickerId, disappearingDuration })
}

const buildReplyTo = (originalMsg) => {
  if (!originalMsg) return null
  return {
    messageId: originalMsg.messageId || originalMsg.id || null,
    senderId: originalMsg.senderId || null,
    type: originalMsg.type || 'text',
    text: originalMsg.type === 'text' ? (originalMsg.text || '') : null,
  }
}

const sendMessage = async (conversationId, messageData) => {
  const batch = writeBatch(db)
  const messagesRef = collection(db, 'conversations', conversationId, 'messages')
  const msgRef = doc(messagesRef)
  const expiresAt = messageData.disappearingDuration ? Date.now() + messageData.disappearingDuration : null
  const message = { messageId: msgRef.id, conversationId, senderId: messageData.senderId, receiverId: messageData.receiverId, type: messageData.type, text: messageData.text, mediaURL: messageData.mediaURL, stickerId: messageData.stickerId || null, callType: messageData.callType || null, callStatus: messageData.callStatus || null, replyTo: messageData.replyTo || null, viewOnce: !!messageData.viewOnce, viewOnceOpened: false, status: 'sent', createdAt: serverTimestamp(), expiresAt, deletedFor: [] }
  batch.set(msgRef, message)
  const convRef = doc(db, 'conversations', conversationId)
  // message requests: the requester gets ONE message until accepted; a reply from the other person accepts it
  const cur = (await getDoc(convRef)).data() || {}
  const requestUpdate = {}
  if (cur.pending) {
    if (cur.requestFrom === messageData.senderId) requestUpdate.requestSent = true
    else requestUpdate.pending = false
  }
  batch.update(convRef, { ...requestUpdate, lastMessage: { text: messageData.type === 'text' ? messageData.text : `📎 ${messageData.type}`, type: messageData.type, senderId: messageData.senderId }, lastMessageAt: serverTimestamp(), [`unreadCount.${messageData.receiverId}`]: increment(1) })
  await batch.commit()
  logEvent('message_sent', { type: messageData.type })
  if (messageData.type !== 'call') notifyPush({ type: 'message', conversationId, toUid: messageData.receiverId, kind: messageData.type, text: messageData.text })
  return message
}

// Receiver opened a view-once message: mark it and wipe the media link so it can't be opened again.
export const openViewOnceMessage = async (conversationId, messageId) => {
  await updateDoc(doc(db, 'conversations', conversationId, 'messages', messageId), { viewOnceOpened: true, mediaURL: null })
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
  return onSnapshot(q, (snapshot) => {
    const now = Date.now()
    const messages = snapshot.docs
      .map((d) => ({ ...d.data(), id: d.id }))
      .filter((msg) => !msg.expiresAt || msg.expiresAt > now)
      .filter((msg) => !(msg.deletedFor || []).includes(viewerId))
    callback(messages)
  }, (err) => { console.warn('Messages listener error:', err) })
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
            return { ...conv, id: d.id, otherUser: otherUserSnap.exists() ? otherUserSnap.data() : { uid: otherUserId, username: 'Unknown' } }
          } catch {
            return { ...conv, id: d.id, otherUser: { uid: otherUserId, username: 'Unknown' } }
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
  const text = originalMsg.type === 'text' ? originalMsg.text : null
  const mediaURL = originalMsg.mediaURL || null
  return sendMessage(conversationId, {
    senderId,
    receiverId,
    type: originalMsg.type,
    text,
    mediaURL,
    forwarded: true,
  })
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
