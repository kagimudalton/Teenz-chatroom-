import Ico from '../ui/Ico.jsx'
import RewriteChip from './RewriteChip.jsx'
import { askLyraAbout } from '../../services/aiService.js'
import QuickReplies from "./QuickReplies.jsx"
import MediaPreview from "./MediaPreview.jsx"
import { useState, useRef, useEffect, useCallback } from 'react'
import { useMessages } from '../../hooks/useMessages.js'
import { useAuth } from '../../features/auth/AuthContext.jsx'
import { useWallpaper } from '../../hooks/useWallpaper.js'
import { sendTextMessage, sendStickerMessage, editMessage, EDIT_WINDOW_MS, setTypingStatus, subscribeToTyping, setDisappearingDuration, deleteMessageForUser, deleteMessageForEveryone, pinMessage, unpinMessage, setConversationMuted, clearChatHistory, openViewOnceMessage } from '../../services/chatService.js'
import { checkImageNSFW } from '../../services/moderationService.js'
import { enqueueMedia, useOutbox } from '../../services/outbox.js'
import PendingMedia from './PendingMedia.jsx'
import { subscribeToUserStatus, formatLastSeen, reportUser, blockUser, unblockUser } from '../../services/userService.js'
import { formatTime, getStatusIcon, isEmojiOnly } from '../../utils/helpers.js'
import UserAvatar from '../ui/UserAvatar.jsx'
import { vibeOf, vibePair } from '../../utils/vibe.js'
import FullscreenViewer from '../ui/FullscreenViewer.jsx'
import WallpaperPicker from './WallpaperPicker.jsx'
import EmojiPicker from './EmojiPicker.jsx'
import StickerPicker, { StickerView } from './StickerPicker.jsx'
import FormattingToolbar from './FormattingToolbar.jsx'
import ReportReasonPicker from './ReportReasonPicker.jsx'
import LazyVideo from './LazyVideo.jsx'
import { CachedImg, CachedVideo } from './CachedMedia.jsx'
import AudioRecorder from './AudioRecorder.jsx'
import { ensureAlarmPermissions, setScreenSecure } from '../../services/nativeNotify.js'
import PlanCard from './PlanCard.jsx'
import WalkCard from './WalkCard.jsx'
import WalkModal from './WalkModal.jsx'
import { isWalk } from '../../utils/walk.js'
import PlanModal from './PlanModal.jsx'
import { isPlan } from '../../utils/plan.js'
import { addReminder } from '../../services/remindersService.js'
import { batteryLine } from './SocialBattery.jsx'
import VoiceMessagePlayer from './VoiceMessagePlayer.jsx'
import FormattedText from './FormattedText.jsx'
import MessageReactions from './MessageReactions.jsx'
import ForwardModal from './ForwardModal.jsx'
import toast from 'react-hot-toast'
import { useContacts } from '../../features/contacts/ContactsContext.jsx'
import { saveContact } from '../../services/contactsService.js'
import { applyWallpaper } from '../../utils/applyWallpaper.js'
import MessageTicks from '../ui/MessageTicks.jsx'
import ScheduleModal from './ScheduleModal.jsx'
import RequestBar from './RequestBar.jsx'
import SafetyNumber from './SafetyNumber.jsx'
import Mascot from '../ui/Mascot.jsx'
import { peerDevicesChanged, loadMedia, peerHasKeys, plainFallbackAllowed } from '../../services/e2eeService.js'
import { translateText } from '../../services/translateService.js'

const MessageArea = ({ conversationId, otherUser: otherUserProp, onBackToSidebar, onStartCall, onExitChat, disappearingDuration, isLocked, hasPinSet, onToggleLock, isBlocked, pinnedMessage, isMuted, conv }) => {
  const { nameOf, isContact } = useContacts()
  const { user, refreshProfile } = useAuth()
  // some built-in profiles (such as Amiko Team) have no id stored inside them: take it from the chat itself
  const otherUser = otherUserProp?.uid ? otherUserProp : { ...(otherUserProp || {}), uid: (conv?.participants || String(conversationId || '').split('_')).find((p) => p && p !== user?.uid) }
  const { messages, loading, bottomRef } = useMessages(conversationId)
  const queuedMedia = useOutbox(conversationId)
  useEffect(() => { if (queuedMedia.length) setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 60) }, [queuedMedia.length]) // eslint-disable-line react-hooks/exhaustive-deps
  const slimReply = (r) => (r ? { messageId: r.messageId || r.id || null, id: r.id || null, senderId: r.senderId || null, type: r.type || 'text', text: r.type === 'text' ? (r.text || '') : null } : null)
  const { wallpaper, hasOwnWallpaper, updateWallpaper } = useWallpaper(conversationId)
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [showMediaMenu, setShowMediaMenu] = useState(false)
  const [showWallpaper, setShowWallpaper] = useState(false)
  const [showMenu, setShowMenu] = useState(false)
  const [showEmoji, setShowEmoji] = useState(false)
  const [showStickers, setShowStickers] = useState(false)
  const [showDisappearingMenu, setShowDisappearingMenu] = useState(false)
  const [reportingMsg, setReportingMsg] = useState(null)
  const [showSearch, setShowSearch] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [highlightedMsgId, setHighlightedMsgId] = useState(null)
  const [textSelection, setTextSelection] = useState({ start: 0, end: 0 })
  const [showRecorder, setShowRecorder] = useState(false)
  const [userStatus, setUserStatus] = useState({ isOnline: false, lastSeen: null, isPrivate: false })
  const [editingMsg, setEditingMsg] = useState(null)
  const [editText, setEditText] = useState('')
  const [replyingTo, setReplyingTo] = useState(null)
  const [forwardMsg, setForwardMsg] = useState(null)
  const [fullscreenMedia, setFullscreenMedia] = useState(null)
  const [showSchedule, setShowSchedule] = useState(false)
  const [showPlan, setShowPlan] = useState(false)
  const [showWalk, setShowWalk] = useState(false)
  const [counterPlan, setCounterPlan] = useState(null)
  const [nowTick, setNowTick] = useState(Date.now())
  useEffect(() => { const t = setInterval(() => setNowTick(Date.now()), 15000); return () => clearInterval(t) }, [])
  const viewOnceNextRef = useRef(false)
  const [pendingMedia, setPendingMedia] = useState(null)
  const [showQuick, setShowQuick] = useState(false)
  const [contextMenu, setContextMenu] = useState(null)
  const [translations, setTranslations] = useState({})
  const [showSafety, setShowSafety] = useState(false)
  const [videoUrls, setVideoUrls] = useState({})
  const [videoBusy, setVideoBusy] = useState({})
  const handleLoadVideo = async (msg) => {
    setVideoBusy((b) => ({ ...b, [msg.id]: true }))
    try { const url = await loadMedia(msg); setVideoUrls((v) => ({ ...v, [msg.id]: url })) }
    catch { toast.error('Could not load this video') }
    finally { setVideoBusy((b) => ({ ...b, [msg.id]: false })) }
  }
  const [peerOld, setPeerOld] = useState(false)
  useEffect(() => {
    if (!otherUser?.uid) return
    let alive = true
    peerHasKeys(otherUser.uid).then((ok) => { if (alive) setPeerOld(!ok) }).catch(() => {})
    return () => { alive = false }
  }, [otherUser?.uid, messages.length])
  const shareUpdate = async () => {
    const url = 'https://github.com/kagimudalton/Teenz-chatroom-/releases/tag/latest'
    const text = 'Update Amiko so our chats are private and end-to-end encrypted:'
    try { if (navigator.share) { await navigator.share({ text, url }); return } } catch { return }
    try { await navigator.clipboard.writeText(`${text} ${url}`); toast.success('Update link copied. Send it to them.') } catch { toast(url) }
  }
  useEffect(() => {
    if (!otherUser?.uid) return
    peerDevicesChanged(otherUser.uid).then((changed) => {
      if (changed) toast(`🔐 ${nameOf(otherUser)}'s security code changed (new phone, reinstall or added device). Open the menu and tap Verify if this is unexpected.`, { duration: 9000 })
    }).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [otherUser?.uid])
  const handleTranslate = async (msg) => {
    const id = msg.messageId || msg.id
    setContextMenu(null)
    setTranslations((t) => ({ ...t, [id]: { loading: true } }))
    try {
      const text = await translateText(msg.text)
      setTranslations((t) => ({ ...t, [id]: { text } }))
    } catch (e) {
      setTranslations((t) => ({ ...t, [id]: { error: e.message || 'Could not translate' } }))
    }
  }
  const [otherTyping, setOtherTyping] = useState(false)
  const imageInputRef = useRef(null)
  const videoInputRef = useRef(null)
  const textareaRef = useRef(null)
  const messagesContainerRef = useRef(null)
  const typingTimeoutRef = useRef(null)
  const typingOnRef = useRef(false)

  useEffect(() => {
    if (!otherUser?.uid) return
    const unsubscribe = subscribeToUserStatus(otherUser.uid, setUserStatus)
    return () => unsubscribe()
  }, [otherUser?.uid])

  useEffect(() => {
    if (!conversationId) return
    const unsubscribe = subscribeToTyping(conversationId, (typing) => {
      setOtherTyping(!!typing[otherUser?.uid])
    })
    return () => unsubscribe()
  }, [conversationId, otherUser?.uid])

  // Apply wallpaper directly to DOM
  useEffect(() => {
    applyWallpaper(messagesContainerRef.current?.closest('.message-area'), wallpaper)
  }, [wallpaper])

  const handleTyping = (e) => {
    setText(e.target.value)
    // write "typing" once, not on every key press (every write re-drew the whole chat and list)
    if (!typingOnRef.current) { typingOnRef.current = true; setTypingStatus(conversationId, user.uid, true).catch(() => {}) }
    clearTimeout(typingTimeoutRef.current)
    typingTimeoutRef.current = setTimeout(() => {
      typingOnRef.current = false
      setTypingStatus(conversationId, user.uid, false).catch(() => {})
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

  const handleSendText = async (e) => {
    e.preventDefault()
    if (!text.trim() || sending) return
    setSending(true)
    const msgText = text
    setText('')
    setReplyingTo(null)
    setTextSelection({ start: 0, end: 0 })
    typingOnRef.current = false
    setTypingStatus(conversationId, user.uid, false).catch(() => {})
    try {
      await sendTextMessage(conversationId, user.uid, otherUser.uid, msgText, replyingTo, disappearingDuration)
    } catch (err) {
      toast.error(err.message)
      setText(msgText)
    } finally {
      setSending(false)
    }
  }

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSendText(e) }
  }

  const handleEmojiSelect = (emoji) => {
    const textarea = textareaRef.current
    if (textarea) {
      const start = textarea.selectionStart
      const end = textarea.selectionEnd
      const newText = text.slice(0, start) + emoji + text.slice(end)
      setText(newText)
      setTimeout(() => {
        textarea.selectionStart = start + emoji.length
        textarea.selectionEnd = start + emoji.length
        textarea.focus()
      }, 10)
    } else {
      setText(prev => prev + emoji)
    }
    setShowEmoji(false)
  }

  const handleStickerSelect = async (stickerId) => {
    setShowStickers(false)
    try {
      await sendStickerMessage(conversationId, user.uid, otherUser.uid, stickerId, disappearingDuration)
    } catch (err) {
      toast.error(err.message)
    }
  }

  const handleMediaUpload = async (file, type) => {
    setSending(true)
    setShowMediaMenu(false)
    const sendViewOnce = viewOnceNextRef.current
    viewOnceNextRef.current = false
    const activeReply = replyingTo
    setReplyingTo(null)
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
      await enqueueMedia({ scope: 'dm', convId: conversationId, uid: user.uid, receiverId: otherUser.uid, type, reply: slimReply(activeReply), disappearing: disappearingDuration, viewOnce: sendViewOnce, unchecked }, file)
    } catch (err) {
      toast.error(err.message)
    } finally {
      setSending(false)
    }
  }

  useEffect(() => {
    if (!fullscreenMedia?.once) return
    setScreenSecure(true)
    return () => { setScreenSecure(false) }
  }, [fullscreenMedia])

  const handleOpenViewOnce = async (msg) => {
    try {
      const url = msg.mediaURL || (msg.media ? await loadMedia(msg) : null)
      if (!url) { toast.error('This is no longer available'); return }
      setFullscreenMedia({ url, type: msg.type, once: true })
      openViewOnceMessage(conversationId, msg.id).catch(() => {})
    } catch { toast.error('Could not open this') }
  }

  const handleVoiceNote = async (audioBlob) => {
    const file = new File([audioBlob], `voice_${Date.now()}.webm`, { type: 'audio/webm' })
    setSending(true)
    setShowRecorder(false)
    const activeReply = replyingTo
    setReplyingTo(null)
    try {
      await enqueueMedia({ scope: 'dm', convId: conversationId, uid: user.uid, receiverId: otherUser.uid, type: 'audio', reply: slimReply(activeReply), disappearing: disappearingDuration }, file)
    } catch (err) {
      toast.error(err.message)
    } finally {
      setSending(false)
    }
  }

  const handleEditMessage = async () => {
    if (!editingMsg || !editText.trim()) return
    try {
      await editMessage(conversationId, editingMsg.messageId || editingMsg.id, editText, editingMsg.createdAt)
      toast.success('Message edited!')
      setEditingMsg(null)
      setEditText('')
    } catch (err) {
      toast.error(err.message || 'Failed to edit message')
      setEditingMsg(null)
      setEditText('')
    }
  }

  const canEditMessage = (msg) => {
    if (msg.senderId !== user.uid || msg.type !== 'text' || msg.deletedForEveryone) return false
    const sentTime = msg.createdAt?.toDate ? msg.createdAt.toDate().getTime() : 0
    if (!sentTime) return true // optimistic: allow if timestamp not yet resolved locally
    return Date.now() - sentTime <= EDIT_WINDOW_MS
  }

  const canDeleteForEveryone = (msg) => {
    if (msg.senderId !== user.uid || msg.deletedForEveryone) return false
    const sentTime = msg.createdAt?.toDate ? msg.createdAt.toDate().getTime() : 0
    if (!sentTime) return true
    return Date.now() - sentTime <= EDIT_WINDOW_MS
  }

  const handleDeleteForMe = async (msg) => {
    try {
      await deleteMessageForUser(conversationId, msg.messageId || msg.id, user.uid)
    } catch (err) {
      toast.error('Failed to delete message.')
    }
    setContextMenu(null)
  }

  const handleDeleteForEveryone = async (msg) => {
    try {
      await deleteMessageForEveryone(conversationId, msg.messageId || msg.id, user.uid, msg.createdAt)
      toast.success('Message deleted.')
    } catch (err) {
      toast.error(err.message || 'Failed to delete message.')
    }
    setContextMenu(null)
  }

  const handleToggleMute = async () => {
    try {
      await setConversationMuted(conversationId, user.uid, !isMuted)
      toast.success(isMuted ? 'Notifications unmuted' : 'Chat muted')
    } catch {
      toast.error('Failed to update mute status')
    }
    setShowMenu(false)
  }

  const handleClearChat = async () => {
    if (!window.confirm('Clear all messages in this chat? This only removes them from your view.')) return
    try {
      await clearChatHistory(conversationId, user.uid)
      toast.success('Chat cleared')
    } catch {
      toast.error('Failed to clear chat')
    }
    setShowMenu(false)
  }

  const handleTogglePin = async (msg) => {
    try {
      const isPinned = pinnedMessage?.messageId === (msg.messageId || msg.id)
      if (isPinned) {
        await unpinMessage(conversationId)
      } else {
        await pinMessage(conversationId, msg)
      }
    } catch {
      toast.error('Failed to update pin')
    }
    setContextMenu(null)
  }

  const scrollToMessage = (messageId) => {
    const el = document.getElementById(`msg-${messageId}`)
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      setHighlightedMsgId(messageId)
      setTimeout(() => setHighlightedMsgId(null), 1800)
    }
  }

  const searchResults = searchQuery.trim()
    ? messages.filter(m => m.type === 'text' && m.text?.toLowerCase().includes(searchQuery.trim().toLowerCase()))
    : []

  const handleReport = async () => {
    try {
      await reportUser(user.uid, otherUser.uid, 'Reported by user')
      toast.success('User reported ✅')
      setShowMenu(false)
    } catch {
      toast.error('Failed to report')
    }
  }

  const handleToggleBlock = async () => {
    try {
      if (isBlocked) {
        await unblockUser(user.uid, otherUser.uid)
        await refreshProfile()
        toast.success(`Unblocked ${nameOf(otherUser)}`)
      } else {
        await blockUser(user.uid, otherUser.uid)
        await refreshProfile()
        toast.success(`Blocked ${nameOf(otherUser)}`)
        onExitChat?.()
      }
    } catch {
      toast.error('Failed to update block status')
    }
    setShowMenu(false)
  }

  const handleLongPress = (msg) => {
    setContextMenu(msg)
  }

  const statusText = otherTyping
    ? '✍️ typing...'
    : userStatus.isPrivate
      ? ''
      : userStatus.isOnline
        ? 'Online'
        : formatLastSeen(userStatus.lastSeen)
  const batt = batteryLine(userStatus.battery)

  const groupedMessages = groupByDate(messages)

  return (
    <div className="message-area" onClick={() => { setShowMediaMenu(false); setShowMenu(false); setShowEmoji(false); setShowStickers(false); setShowDisappearingMenu(false); setContextMenu(null) }}>
      {showWalk && <WalkModal me={user.uid} other={otherUser.uid} otherName={nameOf(otherUser)} onClose={() => setShowWalk(false)} onSend={(t) => sendTextMessage(conversationId, user.uid, otherUser.uid, t, null, disappearingDuration)} />}
      {(showPlan || counterPlan) && <PlanModal initial={counterPlan} onClose={() => { setShowPlan(false); setCounterPlan(null) }} onSend={(t) => sendTextMessage(conversationId, user.uid, otherUser.uid, t, null, disappearingDuration)} />}
      {showSchedule && (
        <ScheduleModal conversationId={conversationId} receiverId={otherUser.uid} initialText={text} onClose={() => setShowSchedule(false)} onScheduled={() => setText('')} />
      )}

      {showSafety && <SafetyNumber peerUid={otherUser.uid} peerName={nameOf(otherUser)} onClose={() => setShowSafety(false)} />}
      {fullscreenMedia && (
        <FullscreenViewer mediaURL={fullscreenMedia.url} mediaType={fullscreenMedia.type} onClose={() => setFullscreenMedia(null)} />
      )}

      {showWallpaper && (
        <WallpaperPicker chatId={conversationId} hasOwnWallpaper={hasOwnWallpaper} currentWallpaper={wallpaper} onClose={() => setShowWallpaper(false)} onWallpaperChange={(wp) => { updateWallpaper(wp) }} />
      )}

      {forwardMsg && (
        <ForwardModal message={forwardMsg} onClose={() => setForwardMsg(null)} />
      )}

      {/* Context menu */}
      {contextMenu && (
        <div className="msg-context-menu" onClick={e => e.stopPropagation()}>
          <button onClick={() => { setReplyingTo(contextMenu); setContextMenu(null) }}>↩️ Reply</button>
          <button onClick={async () => {
            await ensureAlarmPermissions()
            const m = contextMenu
            const pick = window.prompt('Remind me in how many hours? (for example 1, 3 or 24)', '3')
            const h = parseFloat(pick || '')
            if (h > 0 && h <= 24 * 30) {
              addReminder(user.uid, { at: Date.now() + h * 3600000, conversationId, preview: m.type === 'text' ? `${nameOf(otherUser)}: ${m.text || ''}` : `${nameOf(otherUser)} sent a ${m.type}` })
              toast.success('Reminder set ⏰')
            }
            setContextMenu(null)
          }}>⏰ Remind me</button>
          {canEditMessage(contextMenu) && (
            <button onClick={() => { setEditingMsg(contextMenu); setEditText(contextMenu.text); setContextMenu(null) }}>✏️ Edit</button>
          )}
          <button onClick={() => { setForwardMsg(contextMenu); setContextMenu(null) }}>↗️ Forward</button>
          {contextMenu.type === 'text' && contextMenu.text && <button onClick={() => handleTranslate(contextMenu)}>🌐 Translate</button>}
          {contextMenu.type === 'text' && contextMenu.text && contextMenu.senderId !== user.uid && <button onClick={() => { askLyraAbout(`Help me reply to this message: "${String(contextMenu.text).slice(0, 600)}"`, 'reply'); setContextMenu(null) }}>✨ Ask Lyra to help reply</button>}
          <button onClick={() => handleTogglePin(contextMenu)}>
            {pinnedMessage?.messageId === (contextMenu.messageId || contextMenu.id) ? '📌 Unpin' : '📌 Pin message'}
          </button>
          {contextMenu.senderId !== user.uid && (
            <button onClick={() => { setReportingMsg(contextMenu); setContextMenu(null) }}>🚩 Report</button>
          )}
          <button onClick={() => handleDeleteForMe(contextMenu)}>🗑️ Delete for me</button>
          {canDeleteForEveryone(contextMenu) && (
            <button onClick={() => handleDeleteForEveryone(contextMenu)}>🚫 Delete for everyone</button>
          )}
          <button onClick={() => setContextMenu(null)}>✕ Close</button>
        </div>
      )}

      {reportingMsg && (
        <ReportReasonPicker
          onClose={() => setReportingMsg(null)}
          onSelect={async (reason) => {
            try {
              await reportUser(user.uid, otherUser.uid, reason, reportingMsg)
              toast.success('Report submitted. Thank you for helping keep the app safe.')
            } catch (err) {
              toast.error('Failed to submit report.')
            }
            setReportingMsg(null)
          }}
        />
      )}

      {/* Header */}
      <div className="msg-header" style={{ '--vibe-line': vibePair(user?.uid, otherUser?.uid) }}>
        <button type="button" className="hb hb-back" onClick={onBackToSidebar} aria-label="Back"><Ico name="back" size={26} /></button>
        <div className="msg-header-user">
          <UserAvatar user={otherUser} size={38} showViewer={true} />
          <div>
            <div className="msg-header-name">{nameOf(otherUser)}</div>
            <div className={`msg-header-status ${userStatus.isOnline ? 'online' : ''} ${otherTyping ? 'typing' : ''}`}>
              {otherTyping ? <>typing<span className="typing-dots"><i /><i /><i /></span></> : <>{statusText}{batt && statusText ? ' · ' : ''}{batt}</>}
            </div>
          </div>
        </div>
        <div className="msg-header-actions">
          {!otherUser?.official && <button type="button" className="hb hb-call" onClick={() => onStartCall('audio')} title="Voice call" aria-label="Voice call"><Ico name="phone" /></button>}
          {!otherUser?.official && <button type="button" className="hb hb-video" onClick={() => onStartCall('video')} title="Video call" aria-label="Video call"><Ico name="video" /></button>}
          <button type="button" className="hb" onClick={(e) => { e.stopPropagation(); setShowMenu(v => !v) }} title="More" aria-label="More"><Ico name="more" /></button>
          {onExitChat && (
            <button type="button" className="hb hb-exit" onClick={(e) => { e.stopPropagation(); onExitChat() }} title="Close chat" aria-label="Close chat"><Ico name="close" size={20} /></button>
          )}
        </div>
        {showMenu && (
          <div className="header-dropdown" onClick={e => e.stopPropagation()}>
            <button onClick={() => { setShowSearch(v => !v); setSearchQuery(''); setShowMenu(false) }}>🔍 Search in chat</button>
            <button onClick={() => { setShowWallpaper(true); setShowMenu(false) }}>🎨 Wallpaper</button>
            {hasPinSet && (
              <button onClick={() => { onToggleLock(); setShowMenu(false) }}>
                {isLocked ? '🔓 Unlock chat' : '🔒 Lock chat'}
              </button>
            )}
            <button onClick={() => { setShowDisappearingMenu(true); setShowMenu(false) }}>
              ⏱️ Disappearing messages {disappearingDuration ? '(on)' : '(off)'}
            </button>
            <button onClick={handleToggleMute}>{isMuted ? '🔔 Unmute' : '🔕 Mute notifications'}</button>
            <button onClick={handleClearChat}>🧹 Clear chat</button>
            <button onClick={handleReport}>🚩 Report</button>
            <button onClick={() => { setShowSafety(true); setShowMenu(false) }}>🔐 Verify encryption</button>
            <button onClick={handleToggleBlock}>{isBlocked ? '✅ Unblock user' : '🚫 Block user'}</button>
          </div>
        )}
        {showDisappearingMenu && (
          <div className="header-dropdown" onClick={e => e.stopPropagation()} style={{ right: 0 }}>
            <button onClick={() => { setDisappearingDuration(conversationId, null); setShowDisappearingMenu(false) }}>Off</button>
            <button onClick={() => { setDisappearingDuration(conversationId, 24 * 60 * 60 * 1000); setShowDisappearingMenu(false) }}>24 hours</button>
            <button onClick={() => { setDisappearingDuration(conversationId, 7 * 24 * 60 * 60 * 1000); setShowDisappearingMenu(false) }}>7 days</button>
            <button onClick={() => { setDisappearingDuration(conversationId, 90 * 24 * 60 * 60 * 1000); setShowDisappearingMenu(false) }}>90 days</button>
            <button onClick={() => setShowDisappearingMenu(false)}>✕ Close</button>
          </div>
        )}
      </div>

      {showSearch && (
        <div className="msg-search-bar">
          <input
            type="text"
            className="msg-search-input"
            placeholder="Search in this chat..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            autoFocus
          />
          <button className="msg-search-close" onClick={() => { setShowSearch(false); setSearchQuery('') }}>✕</button>
          {searchQuery.trim() && (
            <div className="msg-search-results">
              {searchResults.length === 0 ? (
                <p className="msg-search-empty">No messages found</p>
              ) : (
                searchResults.map((m) => (
                  <button
                    key={m.id}
                    className="msg-search-result-item"
                    onClick={() => { scrollToMessage(m.messageId || m.id); setShowSearch(false) }}
                  >
                    <span className="msg-search-result-sender">{m.senderId === user.uid ? 'You' : nameOf(otherUser)}</span>
                    <span className="msg-search-result-text">{m.text}</span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {pinnedMessage && (
        <div className="pinned-message-banner" onClick={() => scrollToMessage(pinnedMessage.messageId)}>
          <span className="pinned-icon">📌</span>
          <span className="pinned-text">
            {pinnedMessage.type === 'text' ? pinnedMessage.text : `📎 ${pinnedMessage.type}`}
          </span>
          <button
            className="pinned-close"
            onClick={(e) => { e.stopPropagation(); unpinMessage(conversationId).catch(() => {}) }}
          >✕</button>
        </div>
      )}

      {/* Messages */}
      <div ref={messagesContainerRef} className="messages-container" style={{ '--vibe-them': vibeOf(otherUser?.uid), '--vibe-me': vibeOf(user?.uid) }}>
        {loading ? (
          <div className="messages-loading">Loading…</div>
        ) : messages.length === 0 ? (
          <div className="messages-empty">
            <Mascot mood="shy" size="4.5rem" />
            <p>No messages yet!</p>
            <p>Say hi to {nameOf(otherUser)} 👋</p>
          </div>
        ) : groupedMessages.map((group) => (
          <div key={group.dateLabel}>
            <div className="date-separator"><span>{group.dateLabel}</span></div>
            {group.messages.map((msg) => (
              <div
                key={msg.id}
                id={`msg-${msg.messageId || msg.id}`}
                className={`msg-bubble-wrap ${msg.senderId === user.uid ? 'mine' : 'theirs'} ${highlightedMsgId === (msg.messageId || msg.id) ? 'highlighted' : ''}`}
                onContextMenu={(e) => { e.preventDefault(); handleLongPress(msg) }}
              >
                {msg.replyTo && (
                  <div className="reply-preview">
                    <span>↩️ {msg.replyTo.text || `📎 ${msg.replyTo.type}`}</span>
                  </div>
                )}
                {msg.forwarded && (
                  <div className="forwarded-label">↗️ Forwarded</div>
                )}
                <div className={`msg-bubble ${msg.senderId === user.uid ? 'mine' : 'theirs'} ${msg.type}`}>
                  {msg.deletedForEveryone ? (
                    <p className="msg-deleted-placeholder">🚫 This message was deleted</p>
                  ) : (
                    <>
                      {msg.type === 'text' && msg.unlockAt && msg.unlockAt > nowTick && msg.senderId !== user.uid && (
                        <div className="capsule sealed">
                          <span className="capsule-icon">🎁</span>
                          <div><b>Time capsule</b><div className="capsule-when">Opens {new Date(msg.unlockAt).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</div></div>
                        </div>
                      )}
                      {msg.type === 'text' && msg.unlockAt && msg.unlockAt > nowTick && msg.senderId === user.uid && (
                        <div className="capsule-tag">🎁 Time capsule · opens {new Date(msg.unlockAt).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</div>
                      )}
                      {msg.type === 'text' && isWalk(msg.text) && <WalkCard text={msg.text} myUid={user.uid} otherName={nameOf(otherUser)} />}
                      {msg.type === 'text' && isPlan(msg.text) && (
                        <PlanCard msg={msg} text={msg.text} collectionPath={`conversations/${conversationId}/messages`} myUid={user.uid} isMine={msg.senderId === user.uid} onCounter={setCounterPlan} />
                      )}
                      {msg.type === 'text' && !isPlan(msg.text) && !isWalk(msg.text) && !(msg.unlockAt && msg.unlockAt > nowTick && msg.senderId !== user.uid) && (
                        <p className={`msg-text ${isEmojiOnly(msg.text) ? 'emoji-only' : ''}`}>
                          <FormattedText text={msg.text} />
                          {msg.edited && <span className="msg-edited"> (edited)</span>}
                        </p>
                      )}
                      {msg.type === 'text' && translations[msg.messageId || msg.id] && (() => {
                        const tr = translations[msg.messageId || msg.id]
                        return (
                          <p className="msg-translation" style={{ fontSize: '.85rem', opacity: .85, borderTop: '1px solid rgba(255,255,255,.2)', marginTop: 4, paddingTop: 4 }}>
                            🌐 {tr.loading ? 'Translating…' : tr.error ? tr.error : tr.text}
                          </p>
                        )
                      })()}
                      {msg.viewOnce && (msg.type === 'image' || msg.type === 'video') && (
                        msg.viewOnceOpened ? (
                          <div className="view-once opened"><span className="view-once-icon">○</span> Opened</div>
                        ) : msg.senderId === user.uid ? (
                          <div className="view-once sent"><span className="view-once-icon">①</span> {msg.type === 'image' ? 'Photo' : 'Video'} · view once</div>
                        ) : (
                          <button type="button" className="view-once tap" onClick={(e) => { e.stopPropagation(); handleOpenViewOnce(msg) }}>
                            <span className="view-once-icon">①</span> Tap to view {msg.type === 'image' ? 'photo' : 'video'}
                          </button>
                        )
                      )}
                      {!msg.viewOnce && msg.type === 'image' && msg.media && !msg.mediaURL && (
                        <div className="msg-media-loading" style={{ padding: '28px 18px', opacity: .8 }}>🔒 Opening photo…</div>
                      )}
                      {!msg.viewOnce && msg.type === 'image' && !(msg.media && !msg.mediaURL) && (
                        <CachedImg url={msg.mediaURL} alt="Shared" className="msg-image" loading="lazy" onClick={(e) => { e.stopPropagation(); setFullscreenMedia({ url: msg.mediaURL, type: 'image' }) }} />
                      )}
                  {!msg.viewOnce && msg.type === 'video' && msg.media && !msg.mediaURL && !videoUrls[msg.id] && (
                    <button type="button" className="msg-media-loading" disabled={!!videoBusy[msg.id]} onClick={(e) => { e.stopPropagation(); handleLoadVideo(msg) }} style={{ padding: '22px 18px', borderRadius: 14, background: 'rgba(255,255,255,.1)' }}>
                      {videoBusy[msg.id] ? '🔒 Unlocking video…' : `▶ Tap to play video (${Math.max(1, Math.round((msg.media.size || 0) / 1048576))} MB)`}
                    </button>
                  )}
                  {!msg.viewOnce && msg.type === 'video' && !(msg.media && !msg.mediaURL && !videoUrls[msg.id]) && (
                    (msg.mediaURL ? <CachedVideo url={msg.mediaURL} className="msg-video" /> : <LazyVideo src={videoUrls[msg.id]} className="msg-video" />)
                  )}
                  {msg.type === 'audio' && msg.media && !msg.mediaURL && (
                    <div className="msg-media-loading" style={{ padding: '14px 18px', opacity: .8 }}>🔒 Opening voice message…</div>
                  )}
                  {msg.type === 'audio' && !(msg.media && !msg.mediaURL) && (
                    <VoiceMessagePlayer mediaURL={msg.mediaURL} />
                  )}
                  {msg.type === 'sticker' && (
                    <div className="msg-sticker">
                      <StickerView id={msg.stickerId} />
                    </div>
                  )}
                  {msg.type === 'call' && (
                    <div className="msg-call">
                      <span className="msg-call-icon">{msg.callStatus === 'missed' ? '📵' : msg.callType === 'video' ? '📹' : '📞'}</span>
                      <span className="msg-call-text">{msg.text}</span>
                    </div>
                  )}
                    </>
                  )}
                  <div className="msg-meta">
                    {msg.unencrypted && <span className="msg-warn" title="Sent without encryption">⚠</span>}
                    <span className="msg-time">{formatTime(msg.createdAt)}</span>
                    {msg.senderId === user.uid && (
                      <span className={`msg-status ${msg.status}`}><MessageTicks status={msg.status} /></span>
                    )}
                  </div>
                </div>
                <MessageReactions message={msg} conversationId={conversationId} />
              </div>
            ))}
          </div>
        ))}
        {queuedMedia.map((it) => <PendingMedia key={it.id} it={it} />)}
        {otherTyping && <div className="typing-bubble" aria-label="typing"><i /><i /><i /></div>}
        <div ref={bottomRef} />
      </div>

      {/* Reply bar */}
      {replyingTo && (
        <div className="reply-bar">
          <div className="reply-bar-content">
            <span className="reply-bar-label">↩️ Replying to</span>
            <span className="reply-bar-text">{replyingTo.type === 'text' ? replyingTo.text?.slice(0, 50) : `📎 ${replyingTo.type}`}</span>
          </div>
          <button className="reply-bar-close" onClick={() => setReplyingTo(null)}>✕</button>
        </div>
      )}

      {/* Edit bar */}
      {editingMsg && (
        <div className="edit-bar">
          <span>✏️ Editing message</span>
          <div className="edit-bar-actions">
            <input className="edit-input" value={editText} onChange={e => setEditText(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleEditMessage()} autoFocus />
            <button className="edit-save-btn" onClick={handleEditMessage}>Save</button>
            <button className="edit-cancel-btn" onClick={() => { setEditingMsg(null); setEditText('') }}>✕</button>
          </div>
        </div>
      )}

      {/* Audio recorder */}
      {showRecorder && (
        <AudioRecorder onSend={handleVoiceNote} onCancel={() => setShowRecorder(false)} />
      )}

      {/* Input bar */}
      {textSelection.end > textSelection.start && (
        <FormattingToolbar onFormat={handleFormat} />
      )}

      {!isContact(otherUser.uid) && !isBlocked && (
        <div className="save-contact-banner">
          <span>{otherUser.username} isn't in your contacts</span>
          <button onClick={async () => { try { await saveContact(user.uid, otherUser.uid, ''); toast.success('Contact saved') } catch (e) { toast.error(e?.code === 'permission-denied' ? 'Could not save: the database rules need updating (publish firestore.rules).' : `Could not save contact (${e?.code || e?.message || 'unknown'}). Try again.`, { id: 'save-contact' }) } }}>Save contact</button>
        </div>
      )}

      {pendingMedia && (
        <MediaPreview
          file={pendingMedia.file}
          type={pendingMedia.type}
          viewOnce={pendingMedia.viewOnce}
          onCancel={() => { viewOnceNextRef.current = false; setPendingMedia(null) }}
          onSend={(f, vo) => { viewOnceNextRef.current = vo; const t = pendingMedia.type; setPendingMedia(null); handleMediaUpload(f, t) }}
        />
      )}

      <QuickReplies open={showQuick} onClose={() => setShowQuick(false)} onPick={(t) => { setText(prev => (prev ? prev + ' ' : '') + t); setTimeout(() => textareaRef.current?.focus(), 10) }} />

      {peerOld && !otherUser?.official && (
        <div className="old-app-banner">
          <span>{plainFallbackAllowed() ? `⚠ ${nameOf(otherUser)} has not updated Amiko yet, so messages to them are NOT encrypted.` : `🔒 ${nameOf(otherUser)} has not updated Amiko yet and cannot receive messages until they do.`}</span>
          <button type="button" onClick={shareUpdate}>Send update link</button>
        </div>
      )}

      {!otherUser?.official && <RequestBar conv={conv} myUid={user.uid} otherName={nameOf(otherUser)} otherUid={otherUser.uid} onGone={onExitChat} refreshProfile={refreshProfile} />}

      {otherUser?.official ? (
        <div className="blocked-banner"><p>📣 Official messages from {nameOf(otherUser)}. You can't reply here.</p></div>
      ) : isBlocked ? (
        <div className="blocked-banner">
          <p>🚫 You've blocked {nameOf(otherUser)}. Unblock them to send messages.</p>
          <button onClick={handleToggleBlock}>Unblock</button>
        </div>
      ) : (
      <form className="msg-input-bar" onSubmit={handleSendText}>
        <div className="media-menu-wrap">
          <button type="button" className={`ib attach ${showMediaMenu ? 'open' : ''}`} aria-label="Attach" onClick={(e) => { e.stopPropagation(); setShowMediaMenu(v => !v); setShowEmoji(false) }}><Ico name="plus" /></button>
          {showMediaMenu && (
            <div className="media-menu" onClick={e => e.stopPropagation()}>
              <button type="button" onClick={() => { viewOnceNextRef.current = false; imageInputRef.current?.click(); setShowMediaMenu(false) }}><i>🖼️</i><span>Image</span></button>
              <button type="button" onClick={() => { viewOnceNextRef.current = false; videoInputRef.current?.click(); setShowMediaMenu(false) }}><i>🎬</i><span>Video</span></button>
              <button type="button" onClick={() => { setShowRecorder(true); setShowMediaMenu(false) }}><i>🎤</i><span>Voice note</span></button>
              <button type="button" onClick={() => { setShowQuick(true); setShowMediaMenu(false) }}><i>⚡</i><span>Quick replies</span></button>
              <button type="button" onClick={() => { viewOnceNextRef.current = true; imageInputRef.current?.click(); setShowMediaMenu(false) }}><i>①</i><span>View-once photo</span></button>
              <button type="button" onClick={() => { viewOnceNextRef.current = true; videoInputRef.current?.click(); setShowMediaMenu(false) }}><i>①</i><span>View-once video</span></button>
              <button type="button" onClick={() => { setShowPlan(true); setShowMediaMenu(false) }}><i>📅</i><span>Plan it</span></button>
              {!otherUser?.official && <button type="button" onClick={() => { setShowWalk(true); setShowMediaMenu(false) }}><i>🚶</i><span>Safe walk</span></button>}
              <button type="button" onClick={() => { setShowSchedule(true); setShowMediaMenu(false) }}><i>🕒</i><span>Schedule message</span></button>
            </div>
          )}
        </div>
        <input type="file" ref={imageInputRef} accept="image/*" style={{ display: 'none' }} onChange={e => { const f = e.target.files[0]; e.target.value = ''; if (f) setPendingMedia({ file: f, type: 'image', viewOnce: viewOnceNextRef.current }) }} />
        <input type="file" ref={videoInputRef} accept="video/*" style={{ display: 'none' }} onChange={e => { const f = e.target.files[0]; e.target.value = ''; if (f) setPendingMedia({ file: f, type: 'video', viewOnce: viewOnceNextRef.current }) }} />
        <div style={{ position: 'relative', flexShrink: 0 }}>
          <button type="button" className="ib" aria-label="Emoji" onClick={(e) => { e.stopPropagation(); setShowEmoji(v => !v); setShowMediaMenu(false); setShowStickers(false) }}><Ico name="smile" /></button>
          {showEmoji && <EmojiPicker onSelect={handleEmojiSelect} onClose={() => setShowEmoji(false)} />}
        </div>
        <div style={{ position: 'relative', flexShrink: 0 }}>
          <button type="button" className="ib" aria-label="Stickers" onClick={(e) => { e.stopPropagation(); setShowStickers(v => !v); setShowMediaMenu(false); setShowEmoji(false) }}><Ico name="sticker" /></button>
          {showStickers && <StickerPicker onSelect={handleStickerSelect} onClose={() => setShowStickers(false)} />}
        </div>
        <RewriteChip text={text} onApply={setText} />
        <textarea ref={textareaRef} className="msg-input" value={text} onChange={handleTyping} onKeyDown={handleKeyDown} onSelect={handleTextSelect} placeholder={`Message ${nameOf(otherUser)}…`} rows={1} maxLength={2000} spellCheck="true" lang="en" />
        <button type="submit" className={`ib send ${text.trim() ? 'active' : ''}`} aria-label="Send" disabled={!text.trim() || sending}><Ico name="send" size={20} /></button>
      </form>
      )}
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

export default MessageArea
