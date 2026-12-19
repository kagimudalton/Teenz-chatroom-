import { useState, useEffect, useRef } from 'react'
import { markSeen } from '../../utils/seenStories.js'
import { recordStoryView, getStoryViewers, subscribeViewCount, setStoryLike, subscribeMyLike, reshareStory } from '../../services/storiesService.js'
import { getOrCreateConversation, sendTextMessage } from '../../services/chatService.js'
import { formatStoryExpiry } from '../../utils/helpers.js'
import StoryOverlays from './StoryOverlays.jsx'
import { STORY_BACKGROUNDS } from './TextStoryComposer.jsx'
import { useCachedUrl } from '../../services/mediaCache.js'
import UserAvatar from '../ui/UserAvatar.jsx'
import toast from 'react-hot-toast'
import { useContacts } from '../../features/contacts/ContactsContext.jsx'

const STORY_DURATION_MS = 5000

const StoryViewer = ({ storyGroup, currentUserId, onClose }) => {
  const { nameOf } = useContacts()
  const { user: storyUser, stories } = storyGroup
  const [currentIndex, setCurrentIndex] = useState(0)
  const [progress, setProgress] = useState(0)
  const [paused, setPaused] = useState(false)
  const [viewers, setViewers] = useState(null)
  const [showViewers, setShowViewers] = useState(false)
  const [counts, setCounts] = useState({ views: 0, likes: 0 })
  const viewCount = counts.views
  const [liked, setLiked] = useState(false)
  const [resharing, setResharing] = useState(false)
  const [replyText, setReplyText] = useState('')
  const [sendingReply, setSendingReply] = useState(false)
  const progressRef = useRef(null)
  const videoRef = useRef(null)
  const currentStory = stories[currentIndex]
  const isOwner = currentUserId === storyUser.uid
  const mediaSrc = useCachedUrl(currentStory?.mediaURL)
  const musicSrc = useCachedUrl(currentStory?.musicURL)

  useEffect(() => {
    if (!isOwner || !currentStory) return
    setCounts({ views: 0, likes: 0 })
    return subscribeViewCount(currentStory.storyId, setCounts)
  }, [isOwner, currentStory?.storyId])

  useEffect(() => {
    if (isOwner || !currentStory) return
    setLiked(false)
    return subscribeMyLike(currentStory.storyId, currentUserId, setLiked)
  }, [isOwner, currentStory?.storyId])

  const toggleLike = () => { const v = !liked; setLiked(v); setStoryLike(currentStory.storyId, currentUserId, v).catch(() => setLiked(!v)) }
  const doReshare = async () => {
    if (resharing) return
    setResharing(true)
    try { await reshareStory(currentUserId, currentStory, nameOf(storyUser)); toast.success('Added to your status ↻') } catch (e) { toast.error(e.message) } finally { setResharing(false) }
  }

  useEffect(() => {
    if (!currentStory) return
    recordStoryView(currentStory.storyId, currentUserId).catch(() => {})
    markSeen(currentUserId, currentStory.storyId)
    setProgress(0)

    if (currentStory.type === 'video' || currentStory.type === 'audio') return

    const startTime = Date.now()
    progressRef.current = setInterval(() => {
      if (paused) return
      const elapsed = Date.now() - startTime
      const pct = Math.min((elapsed / STORY_DURATION_MS) * 100, 100)
      setProgress(pct)
      if (pct >= 100) goNext()
    }, 50)
    return () => clearInterval(progressRef.current)
  }, [currentIndex, paused])

  const handleVideoTimeUpdate = () => {
    if (!videoRef.current) return
    const pct = (videoRef.current.currentTime / videoRef.current.duration) * 100
    setProgress(pct)
  }

  const goNext = () => {
    clearInterval(progressRef.current)
    if (currentIndex < stories.length - 1) setCurrentIndex(i => i + 1)
    else onClose()
  }

  const goPrev = () => {
    clearInterval(progressRef.current)
    if (currentIndex > 0) setCurrentIndex(i => i - 1)
  }

  const handleTap = (e) => {
    const x = e.clientX
    const width = window.innerWidth
    if (x < width / 3) goPrev(); else goNext()
  }

  const handleViewers = async () => {
    if (!isOwner) return
    setShowViewers(true)
    setPaused(true)
    try {
      const list = await getStoryViewers(currentStory.storyId, currentUserId, storyUser.uid)
      setViewers(list)
    } catch { setViewers([]) }
  }

  const handleSendReply = async (e) => {
    e.preventDefault()
    if (!replyText.trim() || sendingReply) return
    setSendingReply(true)
    try {
      const conversationId = await getOrCreateConversation(currentUserId, storyUser.uid)
      const prefix = currentStory.type === 'text'
        ? `Replied to your status "${(currentStory.text || '').slice(0, 40)}": `
        : 'Replied to your status: '
      await sendTextMessage(conversationId, currentUserId, storyUser.uid, prefix + replyText.trim())
      toast.success('Reply sent!')
      setReplyText('')
    } catch (err) {
      toast.error('Failed to send reply.')
    } finally {
      setSendingReply(false)
    }
  }

  if (!currentStory) return null

  return (
    <div className="story-viewer" onClick={handleTap}>
      <div className="story-progress-bars">
        {stories.map((_, i) => (
          <div key={i} className="story-progress-track">
            <div className="story-progress-fill" style={{ width: i < currentIndex ? '100%' : i === currentIndex ? `${progress}%` : '0%' }} />
          </div>
        ))}
      </div>
      <div className="story-header" onClick={e => e.stopPropagation()}>
        <div className="story-user-info">
          <UserAvatar user={storyUser} size={36} />
          <div>
            <span className="story-username">{nameOf(storyUser)}</span>
            <span className="story-expiry">{formatStoryExpiry(currentStory.expiresAt)}{currentStory.resharedFrom ? ` · ↻ from ${currentStory.resharedFrom.name || 'someone'}` : ''}</span>
          </div>
        </div>
        <div className="story-header-actions">
          {isOwner && <button className="viewers-btn" onClick={handleViewers}>👁️ {viewCount}{counts.likes > 0 ? `  ❤️ ${counts.likes}` : ''}</button>}
          <button className="story-close-btn" onClick={(e) => { e.stopPropagation(); onClose() }}>✕</button>
        </div>
      </div>
      <div className="story-content">
        {(currentStory.type === 'image' || currentStory.type === 'video') && (
          <div className="story-frame">
          {currentStory.type === 'image' && <img src={mediaSrc} alt="Story" className="story-media" draggable={false} />}
          {currentStory.type === 'video' && (
            <video
              ref={videoRef}
              src={mediaSrc}
              className="story-media"
              autoPlay
              playsInline
              onEnded={goNext}
              onTimeUpdate={handleVideoTimeUpdate}
            />
          )}
            {currentStory.overlays?.length > 0 && <StoryOverlays items={currentStory.overlays} />}
          </div>
        )}
        {currentStory.type === 'text' && (
          <div
            className="story-text-card"
            style={{ background: STORY_BACKGROUNDS.find(bg => bg.key === currentStory.background)?.css || currentStory.backgroundColor || '#6C4DFF' }}
          >
            <p>{currentStory.text}</p>
          </div>
        )}
        {currentStory.type === 'audio' && (
          <div className="story-audio-card">
            <div className="story-audio-icon">🎤</div>
            <p className="story-audio-label">Audio status</p>
            <audio
              ref={videoRef}
              src={mediaSrc}
              autoPlay
              onEnded={goNext}
              onTimeUpdate={handleVideoTimeUpdate}
            />
          </div>
        )}
        {currentStory.musicURL && currentStory.type !== 'audio' && (
          <audio src={musicSrc} autoPlay loop style={{ display: 'none' }} />
        )}
        {currentStory.caption && <div className="story-caption">{currentStory.caption}</div>}
      </div>
      {!isOwner && !showViewers && (
        <form className="story-reply-bar" onClick={e => e.stopPropagation()} onSubmit={handleSendReply}>
          <input
            type="text"
            className="story-reply-input"
            placeholder={`Reply to ${nameOf(storyUser)}...`}
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            onFocus={() => setPaused(true)}
            onBlur={() => { if (!replyText) setPaused(false) }}
            maxLength={300}
          />
          <button type="submit" className="story-reply-send-btn" disabled={!replyText.trim() || sendingReply}>➤</button>
          <button type="button" className={`story-act ${liked ? 'on' : ''}`} aria-label="Like" onClick={toggleLike}>{liked ? '❤️' : '🤍'}</button>
          {currentStory.allowReshare && <button type="button" className="story-act" aria-label="Reshare" disabled={resharing} onClick={doReshare}>↻</button>}
        </form>
      )}

      {showViewers && (
        <div className="viewers-panel" onClick={e => e.stopPropagation()}>
          <div className="viewers-panel-header">
            <h3>Viewers ({viewers?.length ?? viewCount})</h3>
            <button onClick={() => { setShowViewers(false); setPaused(false) }}>✕</button>
          </div>
          <div className="viewers-list">
            {viewers === null && <div className="viewers-loading">Loading…</div>}
            {viewers?.length === 0 && <div className="viewers-empty">No viewers yet 👀</div>}
            {viewers?.map((v) => (
              <div key={v.uid} className="viewer-item">
                <UserAvatar user={v} size={36} />
                <span>{v.username}</span>{v.liked && <i className="viewer-like">❤️</i>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

export default StoryViewer
