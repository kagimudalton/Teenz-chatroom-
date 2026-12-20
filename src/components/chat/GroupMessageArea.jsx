import Ico from '../ui/Ico.jsx'
import RewriteChip from './RewriteChip.jsx'
import { useState, useRef, useEffect } from 'react'
import { useAuth } from '../../features/auth/AuthContext.jsx'
import { subscribeToGroupMessages, sendGroupMessage, sendGroupStickerMessage, markGroupAsRead, setGroupDisappearingDuration, setGroupTypingStatus, subscribeToGroupTyping, leaveGroup } from '../../services/groupService.js'
import { checkImageNSFW } from '../../services/moderationService.js'
import { useWallpaper } from '../../hooks/useWallpaper.js'
import { applyWallpaper } from '../../utils/applyWallpaper.js'
import LazyVideo from './LazyVideo.jsx'
import { CachedImg, CachedVideo } from './CachedMedia.jsx'
import { formatTime, isEmojiOnly } from '../../utils/helpers.js'
import UserAvatar from '../ui/UserAvatar.jsx'
import FullscreenViewer from '../ui/FullscreenViewer.jsx'
import EmojiPicker from './EmojiPicker.jsx'
import GroupInfoModal from './GroupInfoModal.jsx'
import StickerPicker, { StickerView } from './StickerPicker.jsx'
import FormattingToolbar from './FormattingToolbar.jsx'
import FocusBar from './FocusBar.jsx'
import PlanCard from './PlanCard.jsx'
import PlanModal from './PlanModal.jsx'
import { isPlan } from '../../utils/plan.js'
import FormattedText from './FormattedText.jsx'
import AudioRecorder from './AudioRecorder.jsx'
import VoiceMessagePlayer from './VoiceMessagePlayer.jsx'
import QuickReplies from './QuickReplies.jsx'
import MediaPreview from './MediaPreview.jsx'
import Mascot from '../ui/Mascot.jsx'
import { loadMedia } from '../../services/e2eeService.js'
import { enqueueMedia, useOutbox } from '../../services/outbox.js'
import PendingMedia from './PendingMedia.jsx'
import toast from 'react-hot-toast'

const GroupMessageArea = ({ group, onBackToSidebar, onExitChat, isLocked, hasPinSet, onToggleLock }) => {
  const { user, userProfile } = useAuth()
  const [messages, setMessages] = useState([])
  const [loading, setLoading] = useState(true)
  const [text, setText] = useState('')
  const [textSelection, setTextSelection] = useState({ start: 0, end: 0 })
  const [sending, setSending] = useState(false)
  const [showEmoji, setShowEmoji] = useState(false)
  const [othersTyping, setOthersTyping] = useState(false)
  const typingTimeoutRef = useRef(null)
  const typingOnRef = useRef(false)
  const [showMenu, setShowMenu] = useState(false)
  const [showMediaMenu, setShowMediaMenu] = useState(false)
  const [showPlan, setShowPlan] = useState(false)
  const [counterPlan, setCounterPlan] = useState(null)
  const [showStickers, setShowStickers] = useState(false)
  const [showDisappearingMenu, setShowDisappearingMenu] = useState(false)
  const [showGroupInfo, setShowGroupInfo] = useState(false)
  const [showRecorder, setShowRecorder] = useState(false)
  const [fullscreenMedia, setFullscreenMedia] = useState(null)
  const [videoUrls, setVideoUrls] = useState({})
  const [videoBusy, setVideoBusy] = useState({})
  const isPrivate = group.isPublic !== true
  const warnMissing = (res) => { const n = res?._missing?.length || 0; if (n) toast(`${n} member${n > 1 ? 's' : ''} have not updated Amiko yet and cannot read this until they do.`, { icon: '🔒', id: 'grp-missing' }) }
  const handleLoadVideo = async (msg) => {
    setVideoBusy((b) => ({ ...b, [msg.id]: true }))
    try { const url = await loadMedia(msg); setVideoUrls((v) => ({ ...v, [msg.id]: url })) }
    catch { toast.error('Could not load this video') }
    finally { setVideoBusy((b) => ({ ...b, [msg.id]: false })) }
  }
  const bottomRef = useRef(null)
  const queuedMedia = useOutbox(group.id)
  const messagesContainerRef = useRef(null)
  const { wallpaper } = useWallpaper(group.id)
  useEffect(() => { applyWallpaper(messagesContainerRef.current?.closest('.message-area'), wallpaper) }, [wallpaper])
  const [pendingMedia, setPendingMedia] = useState(null)
  const [showQuick, setShowQuick] = useState(false)
  const imageInputRef = useRef(null)
  const videoInputRef = useRef(null)
  const textareaRef = useRef(null)

  useEffect(() => {
    if (!group?.id) return
    const unsubscribe = subscribeToGroupMessages(group.id, user?.uid, (msgs) => {
      setMessages(msgs)
      setLoading(false)
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 100)
    })
    return () => unsubscribe()
  }, [group?.id, user?.uid])

  useEffect(() => {
    if (!group?.id || !user?.uid) return
    markGroupAsRead(group.id, user.uid).catch(console.error)
  }, [group?.id, user?.uid])

  useEffect(() => {
    if (!group?.id) return
    const unsubscribe = subscribeToGroupTyping(group.id, (typingMap) => {
      const someoneElseTyping = Object.entries(typingMap).some(([uid, isTyping]) => isTyping && uid !== user?.uid)
      setOthersTyping(someoneElseTyping)
    })
    return () => unsubscribe()
  }, [group?.id, user?.uid])

  const handleSend = async (e) => {
    e.preventDefault()
    if (!text.trim() || sending) return
    setSending(true)
    const msgText = text
    setText('')
    setTextSelection({ start: 0, end: 0 })
    typingOnRef.current = false
    setGroupTypingStatus(group.id, user.uid, false).catch(() => {})
    try {
      warnMissing(await sendGroupMessage(group.id, user.uid, userProfile?.username || 'User', msgText, 'text', null, null, group.disappearingDuration))
    } catch (err) {
      toast.error(err.message)
      setText(msgText)
    } finally {
      setSending(false)
    }
  }

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(e) }
  }

  const handleTyping = (e) => {
    setText(e.target.value)
    if (!group?.id || !user?.uid) return
    if (!typingOnRef.current) { typingOnRef.current = true; setGroupTypingStatus(group.id, user.uid, true).catch(() => {}) }
    clearTimeout(typingTimeoutRef.current)
    typingTimeoutRef.current = setTimeout(() => {
      typingOnRef.current = false
      setGroupTypingStatus(group.id, user.uid, false).catch(() => {})
    }, 2500)
  }

  const handleTextSelect = (e) => {
    setTextSelection({ start: e.target.selectionStart, end: e.target.selectionEnd })
  }

  const handleFormat = (marker) => {
    const { start, end } = textSelection
    if (start === end) return
    const before = text.slice(0, start)
    const selected = text.slice(start, end)
    const after = text.slice(end)
    const newText = `${before}${marker}${selected}${marker}${after}`
    setText(newText)
    const newCursorPos = end + marker.length * 2
    setTextSelection({ start: 0, end: 0 })
    setTimeout(() => {
      const textarea = textareaRef.current
      if (textarea) {
        textarea.selectionStart = newCursorPos
        textarea.selectionEnd = newCursorPos
        textarea.focus()
      }
    }, 0)
  }

  const handleEmojiSelect = (emoji) => {
    setText(prev => prev + emoji)
    setShowEmoji(false)
    textareaRef.current?.focus()
  }

  const handleMedia = async (file, type) => {
    setSending(true)
    setShowMediaMenu(false)
    try {
      let unchecked = false
      if (type === 'image') {
        try {
          const { flagged } = await checkImageNSFW(file)
          if (flagged) {
            toast.error("This image can't be sent — it looks like it may contain explicit content.")
            return
          }
        } catch { unchecked = true }
      }
      await enqueueMedia({ scope: 'group', groupId: group.id, uid: user.uid, senderName: userProfile?.username || 'User', type, disappearing: group.disappearingDuration || null, unchecked }, file)
    } catch (err) {
      toast.error(err.message)
    } finally {
      setSending(false)
    }
  }

  const handleStickerSelect = async (stickerId) => {
    setShowStickers(false)
    try {
      warnMissing(await sendGroupStickerMessage(group.id, user.uid, userProfile?.username || 'User', stickerId, group.disappearingDuration))
    } catch (err) {
      toast.error(err.message)
    }
  }

  const handleVoiceNote = async (audioBlob) => {
    const file = new File([audioBlob], `voice_${Date.now()}.webm`, { type: 'audio/webm' })
    setSending(true)
    setShowRecorder(false)
    try {
      await enqueueMedia({ scope: 'group', groupId: group.id, uid: user.uid, senderName: userProfile?.username || 'User', type: 'audio', disappearing: group.disappearingDuration || null }, file)
    } catch (err) {
      toast.error(err.message)
    } finally {
      setSending(false)
    }
  }

  const handleLeave = async () => {
    if (!confirm('Leave this group?')) return
    try {
      await leaveGroup(group.id, user.uid)
      toast.success('Left group')
      onBackToSidebar()
    } catch {
      toast.error('Failed to leave group')
    }
  }

  const groupedMessages = groupByDate(messages)

  return (
    <div className="message-area" onClick={() => { setShowEmoji(false); setShowMenu(false); setShowMediaMenu(false); setShowStickers(false); setShowDisappearingMenu(false) }}>
      {showGroupInfo && (
        <GroupInfoModal
          group={group}
          currentUserId={user.uid}
          onClose={() => setShowGroupInfo(false)}
          onLeft={onExitChat}
        />
      )}

      {fullscreenMedia && (
        <FullscreenViewer mediaURL={fullscreenMedia.url} mediaType={fullscreenMedia.type} onClose={() => setFullscreenMedia(null)} />
      )}
      {/* Header */}
      <div className="msg-header">
        <button type="button" className="hb hb-back" onClick={onBackToSidebar} aria-label="Back"><Ico name="back" size={26} /></button>
        <div className="msg-header-user" onClick={(e) => { e.stopPropagation(); setShowGroupInfo(true) }}>
          <div className="room-avatar">
            {group.photoURL
              ? <img src={group.photoURL} style={{ width: 40, height: 40, borderRadius: '50%', objectFit: 'cover', cursor: 'pointer' }} onClick={(e) => { e.stopPropagation(); setFullscreenMedia({ url: group.photoURL, type: 'image' }) }} />
              : <div style={{ width: 40, height: 40, borderRadius: '50%', background: 'linear-gradient(135deg,var(--accent-purple),#5ad0ff)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.3rem' }}>{group.name?.match(/\p{Extended_Pictographic}/u)?.[0] || '👥'}</div>
            }
          </div>
          <div>
            <div className="msg-header-name">{group.name}</div>
            <div className="msg-header-status">{othersTyping ? '✍️ typing...' : isPrivate ? `🔒 ${group.members?.length} members · private` : '🌐 Public room · not private'}</div>
          </div>
        </div>
        <div className="msg-header-actions">
          <button type="button" className="hb" onClick={(e) => { e.stopPropagation(); setShowMenu(v => !v) }} title="More" aria-label="More"><Ico name="more" /></button>
          {onExitChat && (
            <button type="button" className="hb hb-exit" onClick={(e) => { e.stopPropagation(); onExitChat() }} title="Close chat" aria-label="Close chat"><Ico name="close" size={20} /></button>
          )}
        </div>
        {showMenu && (
          <div className="header-dropdown" onClick={e => e.stopPropagation()}>
            {hasPinSet && (
              <button onClick={() => { onToggleLock(); setShowMenu(false) }}>
                {isLocked ? '🔓 Unlock chat' : '🔒 Lock chat'}
              </button>
            )}
            <button onClick={() => { setShowDisappearingMenu(true); setShowMenu(false) }}>
              ⏱️ Disappearing messages {group.disappearingDuration ? '(on)' : '(off)'}
            </button>
            <button onClick={() => { setShowGroupInfo(true); setShowMenu(false) }}>ℹ️ Group info</button>
            <button onClick={handleLeave}>🚪 Leave Group</button>
          </div>
        )}
        {showDisappearingMenu && (
          <div className="header-dropdown" onClick={e => e.stopPropagation()} style={{ right: 0 }}>
            <button onClick={() => { setGroupDisappearingDuration(group.id, null); setShowDisappearingMenu(false) }}>Off</button>
            <button onClick={() => { setGroupDisappearingDuration(group.id, 24 * 60 * 60 * 1000); setShowDisappearingMenu(false) }}>24 hours</button>
            <button onClick={() => { setGroupDisappearingDuration(group.id, 7 * 24 * 60 * 60 * 1000); setShowDisappearingMenu(false) }}>7 days</button>
            <button onClick={() => { setGroupDisappearingDuration(group.id, 90 * 24 * 60 * 60 * 1000); setShowDisappearingMenu(false) }}>90 days</button>
            <button onClick={() => setShowDisappearingMenu(false)}>✕ Close</button>
          </div>
        )}
      </div>

      <FocusBar groupId={group.id} user={user} name={userProfile?.username || 'Someone'} announce={(t) => sendGroupMessage(group.id, user.uid, userProfile?.username || 'User', t, 'text', null, null, group.disappearingDuration).catch(() => {})} />

      {/* Messages */}
      <div ref={messagesContainerRef} className="messages-container">
        <div className="e2ee-note" style={{ textAlign: 'center', fontSize: '.78rem', opacity: .75, padding: '8px 14px', margin: '6px auto 2px', maxWidth: 420 }}>
          {isPrivate ? '🔒 Messages in this group are end-to-end encrypted. Only members can read them, not even Amiko.' : '🌐 This is a public room. Anyone can join and read it, so do not share private things here.'}
        </div>
        {loading ? <div className="messages-loading">Loading…</div>
          : messages.length === 0 ? <div className="messages-empty"><Mascot mood="shy" size="4.5rem" /><p>No messages yet!</p><p>Say hi to the group 👋</p></div>
          : groupedMessages.map((group) => (
            <div key={group.dateLabel}>
              <div className="date-separator"><span>{group.dateLabel}</span></div>
              {group.messages.map((msg) => {
                const isMine = msg.senderId === user.uid
                return (
                  <div key={msg.id} className={`msg-bubble-wrap ${isMine ? 'mine' : 'theirs'}`}>
                    <div className={`msg-bubble ${isMine ? 'mine' : 'theirs'} ${msg.type}`}>
                      {!isMine && <div className="group-msg-sender">{msg.senderName}</div>}
                      {msg.type === 'text' && isPlan(msg.text) && <PlanCard msg={msg} text={msg.text} collectionPath={`groups/${group.id}/messages`} myUid={user.uid} isMine={msg.senderId === user.uid} onCounter={setCounterPlan} />}
                      {msg.type === 'text' && !isPlan(msg.text) && <p className={`msg-text ${isEmojiOnly(msg.text) ? 'emoji-only' : ''}`}><FormattedText text={msg.text} /></p>}
                      {msg.type === 'image' && msg.media && !msg.mediaURL && <div className="msg-media-loading" style={{ padding: '28px 18px', opacity: .8 }}>🔒 Opening photo…</div>}
                      {msg.type === 'image' && !(msg.media && !msg.mediaURL) && <CachedImg url={msg.mediaURL} className="msg-image" loading="lazy" onClick={(e) => { e.stopPropagation(); setFullscreenMedia({ url: msg.mediaURL, type: 'image' }) }} />}
                      {msg.type === 'video' && msg.media && !msg.mediaURL && !videoUrls[msg.id] && (
                        <button type="button" className="msg-media-loading" disabled={!!videoBusy[msg.id]} onClick={(e) => { e.stopPropagation(); handleLoadVideo(msg) }} style={{ padding: '22px 18px', borderRadius: 14, background: 'rgba(255,255,255,.1)' }}>
                          {videoBusy[msg.id] ? '🔒 Unlocking video…' : `▶ Tap to play video (${Math.max(1, Math.round((msg.media.size || 0) / 1048576))} MB)`}
                        </button>
                      )}
                      {msg.type === 'video' && !(msg.media && !msg.mediaURL && !videoUrls[msg.id]) && (msg.mediaURL ? <CachedVideo url={msg.mediaURL} className="msg-video" /> : <LazyVideo src={videoUrls[msg.id]} className="msg-video" />)}
                      {msg.type === 'audio' && msg.media && !msg.mediaURL && <div className="msg-media-loading" style={{ padding: '14px 18px', opacity: .8 }}>🔒 Opening voice message…</div>}
                      {msg.type === 'audio' && !(msg.media && !msg.mediaURL) && <VoiceMessagePlayer mediaURL={msg.mediaURL} />}
                      {msg.type === 'sticker' && (
                        <div className="msg-sticker">
                          <StickerView id={msg.stickerId} />
                        </div>
                      )}
                      <div className="msg-meta">
                        <span className="msg-time">{formatTime(msg.createdAt)}</span>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          ))
        }
        {queuedMedia.map((it) => <PendingMedia key={it.id} it={it} />)}
        <div ref={bottomRef} />
      </div>

      {/* Audio recorder */}
      {showRecorder && (
        <AudioRecorder onSend={handleVoiceNote} onCancel={() => setShowRecorder(false)} />
      )}

      {/* Input */}
      {textSelection.end > textSelection.start && (
        <FormattingToolbar onFormat={handleFormat} />
      )}

      <QuickReplies open={showQuick} onClose={() => setShowQuick(false)} onPick={(t) => setText(prev => (prev ? prev + ' ' : '') + t)} />
      {pendingMedia && (
        <MediaPreview
          file={pendingMedia.file}
          type={pendingMedia.type}
          allowViewOnce={false}
          onCancel={() => setPendingMedia(null)}
          onSend={(f) => { const t = pendingMedia.type; setPendingMedia(null); handleMedia(f, t) }}
        />
      )}
      {(showPlan || counterPlan) && <PlanModal initial={counterPlan} onClose={() => { setShowPlan(false); setCounterPlan(null) }} onSend={async (t) => warnMissing(await sendGroupMessage(group.id, user.uid, userProfile?.username || 'User', t, 'text', null, null, group.disappearingDuration))} />}
      <form className="msg-input-bar" onSubmit={handleSend}>
        <div className="media-menu-wrap">
          <button type="button" className={`ib attach ${showMediaMenu ? 'open' : ''}`} aria-label="Attach" onClick={(e) => { e.stopPropagation(); setShowMediaMenu(v => !v); setShowEmoji(false) }}><Ico name="plus" /></button>
          {showMediaMenu && (
            <div className="media-menu" onClick={e => e.stopPropagation()}>
              <button type="button" onClick={() => { imageInputRef.current?.click(); setShowMediaMenu(false) }}><i>🖼️</i><span>Image</span></button>
              <button type="button" onClick={() => { videoInputRef.current?.click(); setShowMediaMenu(false) }}><i>🎬</i><span>Video</span></button>
              <button type="button" onClick={() => { setShowQuick(true); setShowMediaMenu(false) }}><i>⚡</i><span>Quick replies</span></button>
              <button type="button" onClick={() => { setShowRecorder(true); setShowMediaMenu(false) }}><i>🎤</i><span>Voice note</span></button>
              <button type="button" onClick={() => { setShowPlan(true); setShowMediaMenu(false) }}><i>📅</i><span>Plan it</span></button>
            </div>
          )}
        </div>
        <input type="file" ref={imageInputRef} accept="image/*" style={{ display: 'none' }} onChange={e => { const f = e.target.files[0]; e.target.value = ''; if (f) setPendingMedia({ file: f, type: 'image' }) }} />
        <input type="file" ref={videoInputRef} accept="video/*" style={{ display: 'none' }} onChange={e => { const f = e.target.files[0]; e.target.value = ''; if (f) setPendingMedia({ file: f, type: 'video' }) }} />
        <div style={{ position: 'relative', flexShrink: 0 }}>
          <button type="button" className="ib" aria-label="Emoji" onClick={(e) => { e.stopPropagation(); setShowEmoji(v => !v); setShowStickers(false) }}><Ico name="smile" /></button>
          {showEmoji && <EmojiPicker onSelect={handleEmojiSelect} onClose={() => setShowEmoji(false)} />}
        </div>
        <div style={{ position: 'relative', flexShrink: 0 }}>
          <button type="button" className="ib" aria-label="Stickers" onClick={(e) => { e.stopPropagation(); setShowStickers(v => !v); setShowEmoji(false) }}><Ico name="sticker" /></button>
          {showStickers && <StickerPicker onSelect={handleStickerSelect} onClose={() => setShowStickers(false)} />}
        </div>
        <RewriteChip text={text} onApply={setText} />
        <textarea
          ref={textareaRef}
          className="msg-input"
          value={text}
          onChange={handleTyping}
          onKeyDown={handleKeyDown}
          onSelect={handleTextSelect}
          placeholder={`Message ${group.name}…`}
          rows={1}
          maxLength={2000}
          spellCheck="true"
          lang="en"
        />
        <button type="submit" className={`ib send ${text.trim() ? 'active' : ''}`} aria-label="Send" disabled={!text.trim() || sending}><Ico name="send" size={20} /></button>
      </form>
    </div>
  )
}

const groupByDate = (messages) => {
  const groups = {}
  for (const msg of messages) {
    const date = msg.createdAt?.toDate ? msg.createdAt.toDate() : new Date()
    const label = date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })
    if (!groups[label]) groups[label] = []
    groups[label].push(msg)
  }
  return Object.entries(groups).map(([dateLabel, msgs]) => ({ dateLabel, messages: msgs }))
}

export default GroupMessageArea
