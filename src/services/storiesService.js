import { collection, doc, addDoc, getDocs, getDoc, setDoc, query, where, orderBy, onSnapshot, serverTimestamp, Timestamp } from 'firebase/firestore'
import { db } from './firebase.js'
import { uploadStoryMedia } from './cloudinaryService.js'
import { logEvent } from './analyticsService.js'

const tellContacts = (storyId) => { import('./pushService.js').then((m) => m.notifyPush({ type: 'story', storyId })).catch(() => {}) }

// Who may see a new status: decided when it is posted, from the poster's Status privacy setting.
const audienceFields = async (ownerId) => {
  try {
    const p = ((await getDoc(doc(db, 'users', ownerId))).data() || {}).statusPrivacy || {}
    const out = { hideFrom: Array.isArray(p.hideFrom) ? p.hideFrom.slice(0, 200) : [] }
    if (p.mode === 'mutual') out.visibleTo = (await getDocs(collection(db, 'users', ownerId, 'contacts'))).docs.map((d) => d.id)
    return out
  } catch { return {} }
}
export const canSeeStory = (story, viewerId) => story.ownerId === viewerId
  || (!(story.hideFrom || []).includes(viewerId) && (!Array.isArray(story.visibleTo) || story.visibleTo.includes(viewerId)))

const STORY_DURATION_MS = 24 * 60 * 60 * 1000

export const postTextStory = async (ownerId, text, background, musicURL = null) => {
  if (!text.trim()) throw new Error('Status text cannot be empty.')
  const expiresAt = Timestamp.fromDate(new Date(Date.now() + STORY_DURATION_MS))
  const storyRef = await addDoc(collection(db, 'stories'), { ...(await audienceFields(ownerId)), ownerId, mediaURL: null, type: 'text', text: text.trim(), background, musicURL, caption: '', createdAt: serverTimestamp(), expiresAt, viewerCount: 0 })
  logEvent('story_uploaded', { type: 'text' })
  tellContacts(storyRef.id)
  return { storyId: storyRef.id, expiresAt }
}

export const uploadStory = async (ownerId, file, type, caption = '', musicURL = null, overlays = []) => {
  const mediaURL = await uploadStoryMedia(file, type)
  const expiresAt = Timestamp.fromDate(new Date(Date.now() + STORY_DURATION_MS))
  const storyRef = await addDoc(collection(db, 'stories'), { ...(await audienceFields(ownerId)), ownerId, mediaURL, type, caption, musicURL, overlays: (overlays || []).slice(0, 8).map((o) => ({ str: String(o.str).slice(0, 80), x: +o.x, y: +o.y, color: String(o.color), size: +o.size })), createdAt: serverTimestamp(), expiresAt, viewerCount: 0 })
  logEvent('story_uploaded', { type })
  tellContacts(storyRef.id)
  return { storyId: storyRef.id, mediaURL, expiresAt }
}

export const uploadMusicForStory = async (file) => {
  // Reuses the same media upload pipeline — Cloudinary accepts audio files
  // under the 'video' resource type, same as voice notes elsewhere in the app.
  return uploadStoryMedia(file, 'audio')
}

export const recordStoryView = async (storyId, viewerId) => {
  const viewRef = doc(db, 'stories', storyId, 'views', viewerId)
  const existing = await getDoc(viewRef)
  if (!existing.exists()) await setDoc(viewRef, { viewerId, viewedAt: serverTimestamp() })
}

export const getStoryViewers = async (storyId, requestingUserId, ownerId) => {
  if (requestingUserId !== ownerId) throw new Error('Only the story owner can see viewers.')
  const snap = await getDocs(query(collection(db, 'stories', storyId, 'views'), orderBy('viewedAt', 'desc')))
  const viewerIds = snap.docs.map((d) => d.data().viewerId)
  const userDocs = await Promise.all(viewerIds.map((uid) => getDoc(doc(db, 'users', uid))))
  return userDocs.filter((d) => d.exists()).map((d) => d.data())
}

export const subscribeToStories = (viewerId, contactIds, callback) => {
  const now = Timestamp.now()
  const q = query(collection(db, 'stories'), where('expiresAt', '>', now), orderBy('expiresAt', 'asc'))
  return onSnapshot(q, async (snapshot) => {
    const stories = snapshot.docs
      .map((d) => ({ ...d.data(), storyId: d.id }))
      .filter((story) => (story.ownerId === viewerId || story.ownerId === 'teenz_team' || contactIds.has(story.ownerId)) && canSeeStory(story, viewerId))
    const grouped = {}
    for (const story of stories) {
      if (!grouped[story.ownerId]) grouped[story.ownerId] = []
      grouped[story.ownerId].push(story)
    }
    const enriched = await Promise.all(Object.entries(grouped).map(async ([ownerId, ownerStories]) => {
      const userSnap = await getDoc(doc(db, 'users', ownerId))
      return { user: userSnap.exists() ? userSnap.data() : { uid: ownerId, username: 'Unknown' }, stories: ownerStories }
    }))
    callback(enriched)
  })
}
