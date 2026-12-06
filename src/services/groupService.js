import { notifyPush } from './pushService.js'
import { collection, doc, addDoc, getDoc, getDocs, updateDoc, query, where, orderBy, onSnapshot, serverTimestamp, arrayUnion, arrayRemove, writeBatch, increment } from 'firebase/firestore'
import { db } from './firebase.js'
import { uploadToCloudinary } from './cloudinaryService.js'

export const createGroup = async (creatorId, name, memberIds, photoFile = null) => {
  if (!name.trim()) throw new Error('Group name cannot be empty')
  if (memberIds.length < 1) throw new Error('Add at least one member')

  let photoURL = ''
  if (photoFile) {
    photoURL = await uploadToCloudinary(photoFile, 'image')
  }

  const allMembers = [creatorId, ...memberIds.filter(id => id !== creatorId)]

  const groupRef = await addDoc(collection(db, 'groups'), {
    name: name.trim(),
    photoURL,
    creatorId,
    admins: [creatorId],
    members: allMembers,
    createdAt: serverTimestamp(),
    lastMessage: null,
    lastMessageAt: serverTimestamp(),
    unreadCount: Object.fromEntries(allMembers.map(id => [id, 0])),
  })

  return groupRef.id
}

export const sendGroupMessage = async (groupId, senderId, senderName, text, type = 'text', mediaURL = null, stickerId = null, disappearingDuration = null) => {
  const batch = writeBatch(db)
  const msgRef = doc(collection(db, 'groups', groupId, 'messages'))
  const expiresAt = disappearingDuration ? Date.now() + disappearingDuration : null

  const message = {
    messageId: msgRef.id,
    groupId,
    senderId,
    senderName,
    type,
    text,
    mediaURL,
    stickerId,
    status: 'sent',
    createdAt: serverTimestamp(),
    expiresAt,
    deletedFor: [],
    reactions: {},
  }

  const groupSnap = await getDoc(doc(db, 'groups', groupId))
  const members = groupSnap.exists() ? (groupSnap.data().members || []) : []
  const unreadUpdates = {}
  members.forEach((memberId) => {
    if (memberId !== senderId) unreadUpdates[`unreadCount.${memberId}`] = increment(1)
  })

  batch.set(msgRef, message)
  batch.update(doc(db, 'groups', groupId), {
    lastMessage: { text: type === 'text' ? text : `📎 ${type}`, type, senderId, senderName },
    lastMessageAt: serverTimestamp(),
    ...unreadUpdates,
  })

  await batch.commit()
  notifyPush({ type: 'group', groupId, kind: type, text })
  return message
}

export const sendGroupMediaMessage = async (groupId, senderId, senderName, file, type, disappearingDuration = null) => {
  const mediaURL = await uploadToCloudinary(file, type)
  return sendGroupMessage(groupId, senderId, senderName, `📎 ${type}`, type, mediaURL, null, disappearingDuration)
}

export const sendGroupStickerMessage = async (groupId, senderId, senderName, stickerId, disappearingDuration = null) => {
  return sendGroupMessage(groupId, senderId, senderName, null, 'sticker', null, stickerId, disappearingDuration)
}

export const setGroupTypingStatus = async (groupId, userId, isTyping) => {
  await updateDoc(doc(db, 'groups', groupId), {
    [`typing.${userId}`]: isTyping,
  })
}

export const subscribeToGroupTyping = (groupId, callback) => {
  return onSnapshot(doc(db, 'groups', groupId), (snap) => {
    if (snap.exists()) {
      callback(snap.data().typing || {})
    }
  })
}

export const markGroupAsRead = async (groupId, userId) => {
  await updateDoc(doc(db, 'groups', groupId), { [`unreadCount.${userId}`]: 0 })
}

export const setGroupMuted = async (groupId, userId, muted) => {
  await updateDoc(doc(db, 'groups', groupId), {
    [`mutedFor.${userId}`]: muted,
  })
}

export const clearGroupChatHistory = async (groupId, userId) => {
  const snap = await getDocs(collection(db, 'groups', groupId, 'messages'))
  if (snap.empty) return
  const docs = snap.docs
  const CHUNK_SIZE = 400
  for (let i = 0; i < docs.length; i += CHUNK_SIZE) {
    const batch = writeBatch(db)
    docs.slice(i, i + CHUNK_SIZE).forEach((d) => batch.update(d.ref, { deletedFor: arrayUnion(userId) }))
    await batch.commit()
  }
}

export const archiveGroup = async (groupId, userId) => {
  await updateDoc(doc(db, 'groups', groupId), { archivedFor: arrayUnion(userId) })
}

export const unarchiveGroup = async (groupId, userId) => {
  await updateDoc(doc(db, 'groups', groupId), { archivedFor: arrayRemove(userId) })
}

export const setGroupDisappearingDuration = async (groupId, durationMs) => {
  await updateDoc(doc(db, 'groups', groupId), { disappearingDuration: durationMs })
}

export const subscribeToGroupMessages = (groupId, viewerOrCallback, maybeCallback) => {
  const callback = typeof viewerOrCallback === 'function' ? viewerOrCallback : maybeCallback
  const viewerId = typeof viewerOrCallback === 'function' ? null : viewerOrCallback
  const q = query(
    collection(db, 'groups', groupId, 'messages'),
    orderBy('createdAt', 'asc')
  )
  return onSnapshot(q, (snap) => {
    const now = Date.now()
    const messages = snap.docs
      .map(d => ({ ...d.data(), id: d.id }))
      .filter((msg) => !msg.expiresAt || msg.expiresAt > now)
      .filter((msg) => !viewerId || !(msg.deletedFor || []).includes(viewerId))
    callback?.(messages)
  }, (err) => {
    console.warn('Group messages listener error:', err)
    callback?.([])
  })
}

export const subscribeToGroups = (userId, callback) => {
  const q = query(
    collection(db, 'groups'),
    where('members', 'array-contains', userId),
    orderBy('lastMessageAt', 'desc')
  )
  return onSnapshot(q, (snap) => {
    callback(snap.docs.map(d => ({ ...d.data(), id: d.id, isGroup: true })))
  })
}

export const leaveGroup = async (groupId, userId) => {
  await updateDoc(doc(db, 'groups', groupId), {
    members: arrayRemove(userId),
    admins: arrayRemove(userId),
  })
}

export const addGroupMember = async (groupId, userId) => {
  await updateDoc(doc(db, 'groups', groupId), {
    members: arrayUnion(userId),
  })
}

export const removeGroupMember = async (groupId, userId) => {
  await updateDoc(doc(db, 'groups', groupId), {
    members: arrayRemove(userId),
    admins: arrayRemove(userId),
  })
}

export const promoteToAdmin = async (groupId, userId) => {
  await updateDoc(doc(db, 'groups', groupId), {
    admins: arrayUnion(userId),
  })
}

export const demoteFromAdmin = async (groupId, userId) => {
  await updateDoc(doc(db, 'groups', groupId), {
    admins: arrayRemove(userId),
  })
}

export const getGroupInfo = async (groupId) => {
  const snap = await getDoc(doc(db, 'groups', groupId))
  return snap.exists() ? { ...snap.data(), id: snap.id } : null
}

export const getMemberProfiles = async (memberIds) => {
  const profiles = await Promise.all(memberIds.map(async (uid) => {
    const snap = await getDoc(doc(db, 'users', uid))
    return snap.exists() ? { ...snap.data(), uid } : { uid, username: 'Unknown' }
  }))
  return profiles
}

export const forwardToGroup = async (groupId, senderId, senderName, originalMsg) => {
  const text = originalMsg.type === 'text' ? originalMsg.text : null
  const mediaURL = originalMsg.mediaURL || null
  return sendGroupMessage(groupId, senderId, senderName, text, originalMsg.type, mediaURL)
}
