import { notifyPush } from './pushService.js'
import { collection, doc, addDoc, getDoc, getDocs, updateDoc, query, where, orderBy, onSnapshot, serverTimestamp, arrayUnion, arrayRemove, writeBatch, increment } from 'firebase/firestore'
import { db } from './firebase.js'
import { uploadToCloudinary } from './cloudinaryService.js'
import { encryptForGroup, decryptMessage, readPayload, ENC_STUB, encryptAndUploadFile, loadMedia, seedMedia } from './e2eeService.js'

const MAX_BYTES = { image: 25 * 1024 * 1024, audio: 25 * 1024 * 1024, video: 64 * 1024 * 1024 }

// Private groups are end-to-end encrypted. Public rooms (isPublic) are open to everyone, so they stay readable and are labelled as such.
const lockForGroup = async (groupId, senderId, members, payload) => {
  try {
    return await encryptForGroup(groupId, senderId, members, payload) // { enc, missing }
  } catch (e) {
    if (e.message === 'SELF_NOT_READY') throw new Error('Private chats are still setting up on this device. Try again in a moment.')
    throw new Error('Could not encrypt this message, so it was not sent.')
  }
}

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

export const sendGroupMessage = async (groupId, senderId, senderName, text, type = 'text', mediaURL = null, stickerId = null, disappearingDuration = null, extra = {}) => {
  const groupSnap = await getDoc(doc(db, 'groups', groupId))
  const g = groupSnap.exists() ? groupSnap.data() : {}
  const members = g.members || []
  const isPublic = g.isPublic === true

  const batch = writeBatch(db)
  const msgRef = doc(collection(db, 'groups', groupId, 'messages'))
  const expiresAt = disappearingDuration ? Date.now() + disappearingDuration : null

  let enc = null
  let missing = []
  if (!isPublic) {
    const payload = type === 'sticker' ? { stickerId } : (type === 'image' || type === 'video' || type === 'audio') ? { media: extra.media } : { text }
    ;({ enc, missing } = await lockForGroup(groupId, senderId, members, payload))
  }

  const message = {
    messageId: msgRef.id,
    groupId,
    senderId,
    senderName,
    type,
    text: enc ? (type === 'text' ? ENC_STUB : null) : text,
    mediaURL: enc ? null : mediaURL,
    stickerId: enc ? null : stickerId,
    ...(enc ? { enc } : {}),
    status: 'sent',
    createdAt: serverTimestamp(),
    expiresAt,
    deletedFor: [],
    reactions: {},
  }

  const unreadUpdates = {}
  members.forEach((memberId) => {
    if (memberId !== senderId) unreadUpdates[`unreadCount.${memberId}`] = increment(1)
  })

  // the chat list shows the newest text; for private groups that is a locked copy this phone opens itself
  const lastMessage = enc
    ? { type, senderId, senderName, text: type === 'text' ? '🔒 New message' : `📎 ${type}`, ...(type === 'text' && Object.keys(enc.keys).length <= 60 ? { enc } : {}) }
    : { text: type === 'text' ? text : `📎 ${type}`, type, senderId, senderName }

  batch.set(msgRef, message)
  batch.update(doc(db, 'groups', groupId), { lastMessage, lastMessageAt: serverTimestamp(), ...unreadUpdates })

  const committed = batch.commit()
  if (typeof navigator !== 'undefined' && navigator.onLine === false) committed.catch((e) => console.warn('queued group message failed', e))
  else await committed
  notifyPush({ type: 'group', groupId, kind: type, text: enc ? undefined : text })
  return { ...message, _missing: missing } // _missing is not stored: how many members could not read it yet
}

export const sendGroupMediaMessage = async (groupId, senderId, senderName, file, type, disappearingDuration = null) => {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error("You're offline. Photos, videos and voice notes can be sent once you're back online.")
  const gs = await getDoc(doc(db, 'groups', groupId))
  const g = gs.exists() ? gs.data() : {}
  if (g.isPublic === true) {
    const mediaURL = await uploadToCloudinary(file, type)
    return sendGroupMessage(groupId, senderId, senderName, `📎 ${type}`, type, mediaURL, null, disappearingDuration)
  }
  if (file.size > (MAX_BYTES[type] || MAX_BYTES.image)) throw new Error(`This ${type} is too big for a private group (limit ${Math.round((MAX_BYTES[type] || MAX_BYTES.image) / 1048576)} MB).`)
  await lockForGroup(groupId, senderId, g.members || [], { check: 1 }) // fail early, before uploading anything
  let media
  try { media = await encryptAndUploadFile(file) }
  catch (e) { throw new Error(/format|resource|allowed/i.test(e.message || '') ? `The file host refused the private upload. Allow raw uploads for the Cloudinary preset. (${String(e.message || '').slice(0, 110)})` : `Could not upload the private file (${String(e.message || 'unknown').slice(0, 90)}). Check your connection and try again.`) }
  const sent = await sendGroupMessage(groupId, senderId, senderName, null, type, null, null, disappearingDuration, { media })
  try { seedMedia(sent.messageId, URL.createObjectURL(file)) } catch { /* ignore */ }
  return sent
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
  let seq = 0
  return onSnapshot(q, async (snap) => {
    const mine = ++seq
    const now = Date.now()
    const raw = snap.docs
      .map(d => ({ ...d.data(), id: d.id }))
      .filter((msg) => !msg.expiresAt || msg.expiresAt > now)
      .filter((msg) => !viewerId || !(msg.deletedFor || []).includes(viewerId))
    const messages = viewerId ? await Promise.all(raw.map((m) => decryptMessage({ ...m, conversationId: groupId }, viewerId))) : raw
    if (mine !== seq) return
    let current = messages
    callback?.(current)
    // private photos and voice notes unlock in the background; videos wait until tapped
    messages.filter((m) => m.media && !m.mediaURL && (m.type === 'image' || m.type === 'audio')).forEach((m) => {
      loadMedia(m).then((url) => {
        if (mine !== seq) return
        current = current.map((x) => (x.id === m.id ? { ...x, mediaURL: url } : x))
        callback?.(current)
      }).catch(() => {})
    })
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
  let seq = 0
  return onSnapshot(q, async (snap) => {
    const mine = ++seq
    const groups = await Promise.all(snap.docs.map(async (d) => {
      const grp = { ...d.data(), id: d.id, isGroup: true }
      const lm = grp.lastMessage
      if (lm?.enc) {
        try {
          const p = await readPayload({ enc: lm.enc, senderId: lm.senderId, groupId: d.id }, userId)
          grp.lastMessage = { ...lm, text: p.text, encrypted: true }
        } catch { grp.lastMessage = { ...lm, text: '🔒 New message', encrypted: true } }
      } else if (lm && lm.text === undefined && lm.type === 'text') {
        grp.lastMessage = { ...lm, text: '🔒 New message' }
      }
      return grp
    }))
    if (mine === seq) callback(groups)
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
  if (originalMsg.type === 'text') return sendGroupMessage(groupId, senderId, senderName, originalMsg.text || '', 'text')
  if (originalMsg.type === 'sticker') return sendGroupStickerMessage(groupId, senderId, senderName, originalMsg.stickerId)
  if (originalMsg.type === 'image' || originalMsg.type === 'video' || originalMsg.type === 'audio') {
    const url = originalMsg.mediaURL || (originalMsg.media ? await loadMedia(originalMsg) : null)
    if (!url) throw new Error('This file is not available to forward.')
    const blob = await (await fetch(url)).blob()
    const file = new File([blob], `forwarded_${Date.now()}`, { type: originalMsg.media?.mime || blob.type })
    return sendGroupMediaMessage(groupId, senderId, senderName, file, originalMsg.type)
  }
  throw new Error('This kind of message cannot be forwarded.')
}

export const setGroupPhoto = async (groupId, file) => {
  const photoURL = await uploadToCloudinary(file, 'image')
  await updateDoc(doc(db, 'groups', groupId), { photoURL })
  return photoURL
}
