import { useState, useEffect, useRef, useMemo } from 'react'
import { useAuth } from '../features/auth/AuthContext.jsx'
import { useConversations } from '../hooks/useConversations.js'
import { useGroups } from '../hooks/useGroups.js'
import { startOutbox } from '../services/outbox.js'
import { useListPreviews } from '../hooks/useListPreviews.js'
import { previewFor } from '../services/listPreview.js'
import { useCall } from '../hooks/useCall.js'
import { getUserDocument } from '../services/authService.js'
import ConversationList from '../components/chat/ConversationList.jsx'
import MessageArea from '../components/chat/MessageArea.jsx'
import GroupMessageArea from '../components/chat/GroupMessageArea.jsx'
import { IconChat, IconUpdates, IconCompass, IconUser, IconSearch, IconMore, IconPencil, IconClose, IconUsers, IconPalette, IconSettings } from '../components/ui/Icons.jsx'
import Mascot from '../components/ui/Mascot.jsx'
import OfflineBanner from '../components/ui/OfflineBanner.jsx'
import toast from 'react-hot-toast'
import { previewText } from '../utils/plan.js'
import { getSeen, allSeen } from '../utils/seenStories.js'
import ConnectionBanner from '../components/ui/ConnectionBanner.jsx'
import { useConnection } from '../hooks/useConnection.js'
import WalkBar from '../components/chat/WalkBar.jsx'
import { sendTextMessage } from '../services/chatService.js'
import StoryViewer from '../components/stories/StoryViewer.jsx'
import { vibeOf } from '../utils/vibe.js'
import StoriesBar from '../components/stories/StoriesBar.jsx'
import NewChatModal from '../components/chat/NewChatModal.jsx'
import CreateGroupModal from '../components/chat/CreateGroupModal.jsx'
import E2EESetup from '../components/chat/E2EESetup.jsx'
import RoomsModal from '../components/chat/RoomsModal.jsx'
import InviteHandler from '../components/chat/InviteHandler.jsx'
import WelcomeCard from '../components/chat/WelcomeCard.jsx'
import UserAvatar from '../components/ui/UserAvatar.jsx'
import ThemePicker from '../components/ui/ThemePicker.jsx'
import Tour from '../components/ui/Tour.jsx'
import GetAppCard from '../components/ui/GetAppCard.jsx'
import { isRowShown } from '../services/rowPrefs.js'
import AmikoAI from '../components/chat/AmikoAI.jsx'
import AmikoHub from '../components/chat/AmikoHub.jsx'
import { checkAnnouncer } from '../services/announceService.js'
import CallModal from '../components/calls/CallModal.jsx'
import IncomingCallBanner from '../components/calls/IncomingCallBanner.jsx'
import ProfilePage from './ProfilePage.jsx'
import { loadUserTheme } from '../services/themeService.js'
import { formatTimestamp, truncate } from '../utils/helpers.js'
import { requestNotificationPermission, showMessageNotification } from '../services/notificationService.js'
import { markMessagesAsDelivered } from '../services/chatService.js'
import { archiveConversation, unarchiveConversation } from '../services/chatService.js'
import { archiveGroup, unarchiveGroup } from '../services/groupService.js'
import { isUnlockedThisSession, markUnlockedThisSession, verifyPin, lockChat, unlockChat } from '../services/lockService.js'
import LockScreen from '../components/auth/LockScreen.jsx'
import ProfilePhotoViewer from '../components/ui/ProfilePhotoViewer.jsx'
import { useStories } from '../hooks/useStories.js'
import { scheduleNativeAlarm, rememberPeersOf } from '../services/nativeNotify.js'
import { useReminders } from '../hooks/useReminders.js'
import { useScheduledSender } from '../hooks/useScheduledSender.js'
import { getActiveHoliday, isHolidayThemeEnabled, setHolidayThemeEnabled } from '../services/holidayService.js'
import HolidayOverlay from '../components/ui/HolidayOverlay.jsx'
import DailyGreeting from '../components/ui/DailyGreeting.jsx'
import UpdateBanner from '../components/ui/UpdateBanner.jsx'
import SantaAnimation from '../components/ui/SantaAnimation.jsx'
import { useContacts } from '../features/contacts/ContactsContext.jsx'
import { hdUrl } from '../utils/imageQuality.js'
import { useAndroidBack } from '../hooks/useAndroidBack.js'
import PresenceDot from '../components/ui/PresenceDot.jsx'
import { usePresence } from '../hooks/usePresence.js'
import { unlockAudio } from '../services/ringtoneService.js'

const ChatPage = () => {
  const { userProfile, user, refreshProfile } = useAuth()
  const { nameOf } = useContacts()
  useScheduledSender()
  useReminders()
  usePresence()
  useEffect(() => {
    // phones only allow sound after the first touch, so unlock it early (needed for ringtones)
    const unlock = () => unlockAudio()
    window.addEventListener('pointerdown', unlock, { once: true })
    window.addEventListener('keydown', unlock, { once: true })
    return () => { window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock) }
  }, [])
  const { storiesByUser } = useStories()
  useEffect(() => { startOutbox() }, [])
  const [seenTick, setSeenTick] = useState(0)
  useEffect(() => { const h = () => setSeenTick((n) => n + 1); window.addEventListener('teenz-story-seen', h); return () => window.removeEventListener('teenz-story-seen', h) }, [])
  const [statusGroup, setStatusGroup] = useState(null)
  const openStatusOf = (uid) => { const g = storiesByUser.find((x) => x.user?.uid === uid); if (g) setStatusGroup(g) }
  const storyOwnerIds = new Set(storiesByUser.map((g) => g.user?.uid))
  const seenSet = getSeen(user?.uid)
  void seenTick
  const unseenOwnerIds = new Set(storiesByUser.filter((g) => g.user?.uid !== user?.uid && !allSeen(seenSet, g.stories)).map((g) => g.user?.uid))
  const connState = useConnection(user?.uid)
  const kindLabel = (m) => ({ image: '📷 Photo', video: '🎬 Video', audio: '🎤 Voice note', voice: '🎤 Voice note', sticker: '🎭 Sticker', file: '📄 File', capsule: '🎁 Time capsule', gif: '🎞️ GIF' }[m.type] || `📎 ${m.type}`)
  const { conversations, loading: convsLoading } = useConversations()
  // phone app: let Android learn everyone's chat keys, so closed-app alerts can show the real message
  useEffect(() => { rememberPeersOf((conversations || []).map((c) => c.otherUser?.uid)) }, [conversations])
  const { groups, loading: groupsLoading } = useGroups()
  const previewRows = useMemo(() => [
    ...(conversations || []).map((c) => ({ id: c.id, isGroup: false, lm: c.lastMessage, at: c.lastMessageAt?.toMillis?.() || 0 })),
    ...(groups || []).map((g) => ({ id: g.id, isGroup: true, lm: g.lastMessage, at: g.lastMessageAt?.toMillis?.() || 0 })),
  ], [conversations, groups])
  const openedPreview = useListPreviews(previewRows, user?.uid)
  // newest message as text: unlocked copy if this phone has opened it, otherwise a calm placeholder (never a padlock)
  const listText = (data, type) => {
    const lm = data.lastMessage
    if (!lm?.enc) return lm?.text || ''
    const t = openedPreview({ id: data.id, isGroup: type === 'group', at: data.lastMessageAt?.toMillis?.() || 0 })
    return t === undefined ? '…' : (t || 'Message')
  }
  const callHook = useCall()
  // a time capsule sent to me: the phone wakes up when it opens (it never shows the message text)
  useEffect(() => {
    for (const c of conversations || []) {
      const lm = c.lastMessage
      if (lm?.type === 'capsule' && lm.senderId !== user?.uid && lm.unlockAt > Date.now()) {
        scheduleNativeAlarm('cap-' + c.id + '-' + lm.unlockAt, lm.unlockAt, '🎁 Time capsule is open', `${c.otherUser ? nameOf(c.otherUser) : 'A friend'} left you a message. Tap to read it.`)
      }
    }
  }, [conversations, user?.uid]) // eslint-disable-line react-hooks/exhaustive-deps
  const [activeChat, setActiveChat] = useState(null)
  const [showNewChat, setShowNewChat] = useState(false)
  const [showCreateGroup, setShowCreateGroup] = useState(false)
  const [showRooms, setShowRooms] = useState(false)
  const [showThemePicker, setShowThemePicker] = useState(false)
  const [showTour, setShowTour] = useState(false)
  const [showAI, setShowAI] = useState(false)
  const [lyraSeed, setLyraSeed] = useState(null)
  useEffect(() => {
    const f = (e) => { setLyraSeed({ ...(e.detail || {}), id: Date.now() }); setShowAI(true) }
    window.addEventListener('amiko:lyra', f)
    return () => window.removeEventListener('amiko:lyra', f)
  }, [])
  const [showHub, setShowHub] = useState(false)
  const [isDev, setIsDev] = useState(false)
  const [rows, setRows] = useState({ hub: isRowShown('hub'), lyra: isRowShown('lyra') })
  useEffect(() => {
    const f = () => setRows({ hub: isRowShown('hub'), lyra: isRowShown('lyra') })
    window.addEventListener('amiko:rows', f)
    return () => window.removeEventListener('amiko:rows', f)
  }, [])
  useEffect(() => { checkAnnouncer().then((r) => setIsDev(!!r?.admin)).catch(() => {}) }, [user?.uid])
  const [showProfile, setShowProfile] = useState(false)
  const [showCallModal, setShowCallModal] = useState(false)
  const [callerUser, setCallerUser] = useState(null)
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [showHolidayEffects, setShowHolidayEffects] = useState(isHolidayThemeEnabled())
  const [appUnlocked, setAppUnlocked] = useState(isUnlockedThisSession())
  const [chatLockPrompt, setChatLockPrompt] = useState(null) // { type, data } pending unlock
  const [unlockPinInput, setUnlockPinInput] = useState('')
  const [unlockError, setUnlockError] = useState('')
  const [unlockedChatIds, setUnlockedChatIds] = useState(new Set())

  useEffect(() => {
    if (user) loadUserTheme(user.uid)
  }, [user])

  useEffect(() => {
    requestNotificationPermission()
  }, [])

  const prevConvosRef = useRef(new Map())
  const activeChatRef = useRef(activeChat)
  useEffect(() => { activeChatRef.current = activeChat }, [activeChat])

  useEffect(() => {
    if (!user) return
    conversations.forEach((conv) => {
      if (conv.lastMessage && conv.lastMessage.senderId !== user.uid) {
        markMessagesAsDelivered(conv.id, user.uid)
      }
    })
  }, [conversations, user])

  useEffect(() => {
    const prevMap = prevConvosRef.current
    conversations.forEach((conv) => {
      const prevTime = prevMap.get(conv.id)
      const newTime = conv.lastMessageAt?.toMillis?.() || 0
      const isFromOther = conv.lastMessage && conv.lastMessage.senderId !== user?.uid
      const isCurrentlyOpen = activeChatRef.current?.type === 'dm' && activeChatRef.current?.data?.id === conv.id
      const isMuted = conv.mutedFor?.[user?.uid]
      if (prevTime !== undefined && newTime > prevTime && isFromOther && !isMuted && (document.hidden || !isCurrentlyOpen)) {
        previewFor({ id: conv.id, isGroup: false, lm: conv.lastMessage, at: newTime }, user.uid).then((txt) => showMessageNotification({
          title: conv.otherUser ? nameOf(conv.otherUser) : 'New message',
          body: conv.lastMessage.type === 'text' ? truncate(previewText(txt || 'Sent you a message'), 80) : (conv.lastMessage.type === 'capsule' ? '🎁 Time capsule' : `📎 ${conv.lastMessage.type}`),
          icon: conv.otherUser?.photoURL,
          tag: `conv-${conv.id}`,
          onClick: () => handleStartConversation(conv.id, conv.otherUser),
        }))
      }
      prevMap.set(conv.id, newTime)
    })
  }, [conversations, user])

  const prevGroupsRef = useRef(new Map())
  useEffect(() => {
    const prevMap = prevGroupsRef.current
    groups.forEach((grp) => {
      const prevTime = prevMap.get(grp.id)
      const newTime = grp.lastMessageAt?.toMillis?.() || 0
      const isFromOther = grp.lastMessage && grp.lastMessage.senderId !== user?.uid
      const isCurrentlyOpen = activeChatRef.current?.type === 'group' && activeChatRef.current?.data?.id === grp.id
      const isMuted = grp.mutedFor?.[user?.uid]
      if (prevTime !== undefined && newTime > prevTime && isFromOther && !isMuted && (document.hidden || !isCurrentlyOpen)) {
        previewFor({ id: grp.id, isGroup: true, lm: grp.lastMessage, at: newTime }, user.uid).then((txt) => showMessageNotification({
          title: grp.name || 'New group message',
          body: grp.lastMessage.type === 'text' ? truncate(previewText(txt || 'New message'), 80) : (grp.lastMessage.type === 'capsule' ? '🎁 Time capsule' : `📎 ${grp.lastMessage.type}`),
          icon: grp.photoURL,
          tag: `group-${grp.id}`,
          onClick: () => setActiveChat({ type: 'group', data: grp }),
        }))
      }
      prevMap.set(grp.id, newTime)
    })
  }, [groups, user])

  useEffect(() => {
    if (callHook.incomingCall) {
      getUserDocument(callHook.incomingCall.callerId).then(setCallerUser)
    }
  }, [callHook.incomingCall])

  const allChats = [
    ...conversations.map(c => ({ type: 'dm', data: c, time: c.lastMessageAt?.toMillis?.() || 0 })),
    ...groups.map(g => ({ type: 'group', data: g, time: g.lastMessageAt?.toMillis?.() || 0 })),
  ].sort((a, b) => b.time - a.time)

  const [sidebarTab, setSidebarTab] = useState('all')
  const [mainTab, setMainTab] = useState('chats')
  const [searchOpen, setSearchOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const isUnread = (item) => (item.data.unreadCount?.[user?.uid] || 0) > 0
  const isArchived = (item) => (item.data.archivedFor || []).includes(user?.uid)
  const visibleChats = allChats.filter(item => {
    if (sidebarTab === 'archived') return isArchived(item)
    if (isArchived(item)) return false
    if (sidebarTab === 'unread') return isUnread(item)
    if (sidebarTab === 'groups') return item.type === 'group'
    return true
  }).filter(item => {
    const q = search.trim().toLowerCase()
    if (!q) return true
    const name = item.type === 'group' ? (item.data.name || '') : (item.data.otherUser ? nameOf(item.data.otherUser) : '')
    return String(name).toLowerCase().includes(q)
  })
  const totalUnreadCount = allChats.filter(item => !isArchived(item) && isUnread(item)).length
  const totalArchivedCount = allChats.filter(item => isArchived(item) && isUnread(item)).length

  const [archiveContextMenu, setArchiveContextMenu] = useState(null) // { type, data }
  const [fullscreenAvatar, setFullscreenAvatar] = useState(null)

  const handleToggleArchive = async (item) => {
    const isCurrentlyArchived = (item.data.archivedFor || []).includes(user.uid)
    try {
      if (item.type === 'group') {
        await (isCurrentlyArchived ? unarchiveGroup : archiveGroup)(item.data.id, user.uid)
      } else {
        await (isCurrentlyArchived ? unarchiveConversation : archiveConversation)(item.data.id, user.uid)
      }
    } catch (err) {
      console.error('Archive toggle failed:', err)
    }
    setArchiveContextMenu(null)
  }

  const handleUnlockChat = async (e) => {
    e.preventDefault()
    if (!chatLockPrompt) return
    const valid = await verifyPin(unlockPinInput, userProfile?.security?.pinHash)
    if (valid) {
      setUnlockedChatIds(prev => new Set(prev).add(chatLockPrompt.data.id))
      setActiveChat(chatLockPrompt)
      setSidebarOpen(false)
      setChatLockPrompt(null)
      setUnlockPinInput('')
      setUnlockError('')
    } else {
      setUnlockError('Incorrect PIN.')
      setUnlockPinInput('')
    }
  }

  // guided tour: replay from Settings, and offer it once to new users
  useEffect(() => {
    const open = () => { setMainTab('chats'); setSidebarOpen(true); setShowTour(true) }
    window.addEventListener('amiko:tour', open)
    let t
    try { if (!localStorage.getItem('teenz_tour_done')) t = setTimeout(open, 2500) } catch { /* ignore */ }
    return () => { window.removeEventListener('amiko:tour', open); clearTimeout(t) }
  }, [])

  // Phone Back button: close whatever is on top, then go back a screen; at the top it minimises the app
  const backHandlerRef = useRef(null)
  backHandlerRef.current = () => {
    if (showCallModal) return true // never hang up a call by accident
    const overlays = document.querySelectorAll('.story-viewer .story-close-btn, .ppv, .fullscreen-viewer, .report-reason-overlay, .conv-context-overlay, .modal-overlay')
    if (overlays.length) { overlays[overlays.length - 1].click(); return true }
    if (fullscreenAvatar) { setFullscreenAvatar(null); return true }
    if (archiveContextMenu) { setArchiveContextMenu(null); return true }
    if (menuOpen) { setMenuOpen(false); return true }
    if (searchOpen) { setSearch(''); setSearchOpen(false); return true }
    if (showProfile) { setShowProfile(false); return true }
    if (showTour) { setShowTour(false); return true }
    if (showAI) { setShowAI(false); return true }
    if (showHub) { setShowHub(false); return true }
    if (showThemePicker) { setShowThemePicker(false); return true }
    if (showNewChat) { setShowNewChat(false); return true }
    if (showCreateGroup) { setShowCreateGroup(false); return true }
    if (showRooms) { setShowRooms(false); return true }
    if (activeChat && !sidebarOpen) { setSidebarOpen(true); return true }
    if (mainTab !== 'chats') { setMainTab('chats'); return true }
    if (sidebarTab !== 'all') { setSidebarTab('all'); return true }
    return false
  }
  useAndroidBack(backHandlerRef)

  const handleStartCall = (type) => {
    if (!activeChat || activeChat.type !== 'dm') return
    callHook.startCall(activeChat.data.otherUser.uid, activeChat.data.otherUser, type)
    setShowCallModal(true)
  }

  const handleStartConversation = (convId, otherUser) => {
    setActiveChat({ type: 'dm', data: { id: convId, otherUser } })
    setSidebarOpen(false)
  }

  const liveActiveChatData = activeChat
    ? (activeChat.type === 'group'
        ? groups.find(g => g.id === activeChat.data.id) || activeChat.data
        : conversations.find(c => c.id === activeChat.data.id) || activeChat.data)
    : null

  const activeHoliday = getActiveHoliday()

  if (userProfile?.security?.appLockEnabled && userProfile?.security?.pinHash && !appUnlocked) {
    return (
      <LockScreen
        pinHash={userProfile.security.pinHash}
        onUnlock={() => { markUnlockedThisSession(); setAppUnlocked(true) }}
      />
    )
  }

  return (
    <div className="chat-page">
      {archiveContextMenu && (
        <div className="conv-context-overlay" onClick={() => setArchiveContextMenu(null)}>
          <div className="conv-context-menu" onClick={e => e.stopPropagation()}>
            <button onClick={() => handleToggleArchive(archiveContextMenu)}>
              {(archiveContextMenu.data.archivedFor || []).includes(user.uid) ? '📤 Unarchive chat' : '🗄️ Archive chat'}
            </button>
            <button onClick={() => setArchiveContextMenu(null)}>✕ Close</button>
          </div>
        </div>
      )}

      {chatLockPrompt && (
        <div className="lock-screen" onClick={() => { setChatLockPrompt(null); setUnlockPinInput(''); setUnlockError('') }}>
          <div className="lock-screen-card" onClick={e => e.stopPropagation()}>
            <div className="lock-screen-icon">🔒</div>
            <h2>This chat is locked</h2>
            <p>Enter your PIN to open it</p>
            <form onSubmit={handleUnlockChat}>
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                className="lock-pin-input"
                value={unlockPinInput}
                onChange={(e) => setUnlockPinInput(e.target.value.replace(/\D/g, ''))}
                placeholder="••••"
                autoFocus
              />
              {unlockError && <p className="lock-screen-error">{unlockError}</p>}
              <button type="submit" className="lock-unlock-btn" disabled={unlockPinInput.length < 4}>Unlock</button>
            </form>
          </div>
        </div>
      )}

      {statusGroup && <StoryViewer storyGroup={statusGroup} currentUserId={user.uid} onClose={() => setStatusGroup(null)} />}
      {fullscreenAvatar && (
        <ProfilePhotoViewer url={hdUrl(fullscreenAvatar.url)} name={fullscreenAvatar.name} subtitle="Group photo" onClose={() => setFullscreenAvatar(null)} />
      )}

      <OfflineBanner />
      <DailyGreeting />
      <UpdateBanner />
      <SantaAnimation />
      {activeHoliday && showHolidayEffects && (
        <HolidayOverlay particle={activeHoliday.particle} />
      )}
      {callHook.callState === 'incoming' && callHook.incomingCall && (
        <IncomingCallBanner
          call={callHook.incomingCall}
          callerUser={callerUser}
          onAccept={() => { callHook.acceptCall(); setShowCallModal(true) }}
          onReject={callHook.rejectIncomingCall}
        />
      )}

      {showCallModal && (
        <CallModal
          callHook={callHook}
          otherUser={activeChat?.data?.otherUser || callerUser}
          onClose={() => { callHook.hangUp(); setShowCallModal(false) }}
        />
      )}

      {showNewChat && (
        <NewChatModal
          onClose={() => setShowNewChat(false)}
          onStartConversation={(convId, otherUser) => {
            handleStartConversation(convId, otherUser)
            setShowNewChat(false)
          }}
        />
      )}

      <E2EESetup />
      <InviteHandler onStart={(id, u) => handleStartConversation(id, u)} />
      {showRooms && (
        <RoomsModal
          onClose={() => setShowRooms(false)}
          onOpenRoom={(room) => { setActiveChat({ type: 'group', data: room }); setSidebarOpen(false); setShowRooms(false) }}
          onStartChat={(id, u) => { handleStartConversation(id, u); setShowRooms(false) }}
        />
      )}

      {showCreateGroup && (
        <CreateGroupModal
          onClose={() => setShowCreateGroup(false)}
          onGroupCreated={() => setShowCreateGroup(false)}
        />
      )}

      {showThemePicker && <ThemePicker onClose={() => setShowThemePicker(false)} />}
      {showTour && <Tour onClose={() => setShowTour(false)} />}
      {!showTour && <GetAppCard />}
      {showAI && <AmikoAI key={lyraSeed?.id || 'a'} seed={lyraSeed} onClose={() => { setShowAI(false); setLyraSeed(null) }} />}
      {showHub && <AmikoHub onClose={() => setShowHub(false)} />}
      {showProfile && <ProfilePage onClose={() => setShowProfile(false)} />}

      <aside className={`chat-sidebar ${sidebarOpen ? 'open' : 'closed'}`}>
        <ConnectionBanner state={connState} />
        <div className="app-bar">
          {searchOpen ? (
            <div className="app-search">
              <IconSearch size={20} />
              <input autoFocus value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search chats" />
              <button type="button" className="app-icon-btn" aria-label="Close search" onClick={() => { setSearch(''); setSearchOpen(false) }}><IconClose size={20} /></button>
            </div>
          ) : (
            <>
              <div className="app-title">{mainTab === 'updates' ? 'Updates' : <>Amiko</>}</div>
              <div className="app-actions">
                {mainTab === 'chats' && <button type="button" className="app-icon-btn" aria-label="Search" onClick={() => setSearchOpen(true)}><IconSearch /></button>}
                <button type="button" className="app-icon-btn" aria-label="Menu" onClick={() => setMenuOpen((v) => !v)}><IconMore /></button>
              </div>
            </>
          )}
          {menuOpen && (
            <>
              <div className="app-menu-backdrop" onClick={() => setMenuOpen(false)} />
              <div className="app-menu" role="menu">
                <button type="button" onClick={() => { setMenuOpen(false); setShowCreateGroup(true) }}><IconUsers size={20} /> New group</button>
                <button type="button" onClick={() => { setMenuOpen(false); setShowNewChat(true) }}><IconUser size={20} /> Contacts</button>
                <button type="button" onClick={() => { setMenuOpen(false); setShowRooms(true) }}><IconCompass size={20} /> Explore rooms &amp; people</button>
                <button type="button" onClick={() => { setMenuOpen(false); setShowAI(true) }}><span style={{ width: 20, textAlign: 'center' }}>✨</span> Lyra</button>
                <button type="button" onClick={() => { setMenuOpen(false); setShowThemePicker(true) }}><IconPalette size={20} /> Appearance</button>
                {activeHoliday && (
                  <button type="button" onClick={() => { const next = !showHolidayEffects; setShowHolidayEffects(next); setHolidayThemeEnabled(next); setMenuOpen(false) }}>
                    <span style={{ width: 20, textAlign: 'center' }}>{activeHoliday.particle}</span> {showHolidayEffects ? 'Turn off' : 'Turn on'} {activeHoliday.name} effects
                  </button>
                )}
                <button type="button" onClick={() => { setMenuOpen(false); setShowProfile(true) }}><IconSettings size={20} /> Settings</button>
              </div>
            </>
          )}
        </div>

        {mainTab === 'updates' ? (
          <div className="updates-panel">
            <StoriesBar />
            <p className="updates-hint">Stories from people you chat with show up here and disappear after 24 hours. Tap + to share yours.</p>
          </div>
        ) : (
        <>
        <div className="filter-chips" role="tablist">
          {[['all', 'All'], ['unread', 'Unread'], ['groups', 'Groups'], ['archived', 'Archived']].map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={sidebarTab === id} className={`chip ${sidebarTab === id ? 'active' : ''}`} onClick={() => setSidebarTab(id)}>
              {label}
              {id === 'unread' && totalUnreadCount > 0 && <span className="chip-count">{totalUnreadCount}</span>}
              {id === 'archived' && totalArchivedCount > 0 && <span className="chip-count">{totalArchivedCount}</span>}
            </button>
          ))}
        </div>

        {sidebarTab === 'all' && !search && visibleChats.filter(c => c.type !== 'group').length >= 2 && (
          <div className="orbs" aria-label="Recent people">
            {visibleChats.filter(c => c.type !== 'group').slice(0, 10).map(({ type, data }) => (
              <button key={data.id} type="button" className="orb"
                onClick={() => { if (storyOwnerIds.has(data.otherUser?.uid)) openStatusOf(data.otherUser?.uid); else { setActiveChat({ type, data }); setSidebarOpen(false) } }}>
                <span className={`orb-ring ${storyOwnerIds.has(data.otherUser?.uid) ? (unseenOwnerIds.has(data.otherUser?.uid) ? 'ring-live' : 'ring-seen') : 'ring-none'}`}><UserAvatar user={data.otherUser} size={50} /></span>
                <PresenceDot uid={data.otherUser?.uid} />
                <span className="orb-name">{(data.otherUser ? nameOf(data.otherUser) : '').split(' ')[0]}</span>
              </button>
            ))}
          </div>
        )}

        <div className="conv-list">
          {isDev && rows.hub && sidebarTab === 'all' && !search && (
            <button type="button" className="conv-item ai-row hub-row" onClick={() => setShowHub(true)}>
              <div className="conv-avatar-wrap"><span className="ai-orb hub-orb">A</span></div>
              <div className="conv-info">
                <div className="conv-top"><span className="conv-name">Amiko Hub</span><span className="conv-time ai-tag">DEV</span></div>
                <div className="conv-bottom"><span className="conv-last-msg">Announcements, users, rooms, health checks</span></div>
              </div>
            </button>
          )}
          {rows.lyra && sidebarTab === 'all' && !search && (
            <button type="button" className="conv-item ai-row" onClick={() => { setLyraSeed(null); setShowAI(true) }}>
              <div className="conv-avatar-wrap"><span className="ai-orb">✨</span></div>
              <div className="conv-info">
                <div className="conv-top"><span className="conv-name">Lyra</span><span className="conv-time ai-tag">AI</span></div>
                <div className="conv-bottom"><span className="conv-last-msg">Ask for ideas, replies, homework help…</span></div>
              </div>
            </button>
          )}
          {visibleChats.length === 0 && (convsLoading || groupsLoading) && (
            [...Array(6)].map((_, i) => <div key={i} className="conv-skel"><i /><span><b /><b /></span></div>)
          )}
          {visibleChats.length === 0 && !convsLoading && !groupsLoading ? (
            search ? <div className="conv-list-empty"><p>No chats match “{search}”</p></div> :
            sidebarTab === 'all' ? <WelcomeCard onRooms={() => setShowRooms(true)} onFind={() => setShowNewChat(true)} /> :
            <div className="conv-list-empty">
              <Mascot mood="think" size="4.5rem" />
              <p>{sidebarTab === 'unread' ? 'No unread chats' : sidebarTab === 'groups' ? 'No groups yet' : sidebarTab === 'archived' ? 'No archived chats' : 'No chats yet!'}</p>
            </div>
          ) : visibleChats.map(({ type, data }) => {
            const isActive = activeChat?.data?.id === data.id
            return (
              <button
                key={data.id}
                className={`conv-item ${isActive ? 'active' : ''}`}
                style={{ '--vibe': vibeOf(type === 'group' ? data.id : data.otherUser?.uid) }}
                onClick={() => {
                  const isLocked = userProfile?.security?.lockedChatIds?.includes(data.id) && !unlockedChatIds.has(data.id)
                  if (isLocked) {
                    setChatLockPrompt({ type, data })
                  } else {
                    setActiveChat({ type, data })
                    setSidebarOpen(false)
                  }
                }}
                onContextMenu={(e) => { e.preventDefault(); setArchiveContextMenu({ type, data }) }}
              >
                <div className="conv-avatar-wrap">
                  {type === 'group' ? (
                    data.photoURL
                      ? <img src={data.photoURL} style={{ width: 46, height: 46, minWidth: 46, minHeight: 46, borderRadius: '50%', objectFit: 'cover', flexShrink: 0, cursor: 'pointer' }} onClick={(e) => { e.stopPropagation(); setFullscreenAvatar({ url: data.photoURL, type: 'image', name: data.name }) }} />
                      : <div style={{ width: 46, height: 46, minWidth: 46, minHeight: 46, borderRadius: '50%', background: 'linear-gradient(135deg,var(--accent-purple),#5ad0ff)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.3rem', flexShrink: 0 }}>{data.name?.match(/\p{Extended_Pictographic}/u)?.[0] || '👥'}</div>
                  ) : (
                    <>
                      <div className={storyOwnerIds.has(data.otherUser?.uid) ? (unseenOwnerIds.has(data.otherUser?.uid) ? 'story-ring' : 'story-ring story-ring-seen') : 'story-ring-none'}
                        onClick={storyOwnerIds.has(data.otherUser?.uid) ? (e) => { e.stopPropagation(); openStatusOf(data.otherUser?.uid) } : undefined}>
                        <UserAvatar user={data.otherUser} size={46} showViewer={!storyOwnerIds.has(data.otherUser?.uid)} />
                      </div>
                      {unseenOwnerIds.has(data.otherUser?.uid) && <span className="status-badge" title="New status" />}
                      <PresenceDot uid={data.otherUser?.uid} />
                    </>
                  )}
                </div>
                <div className="conv-info">
                  <div className="conv-top">
                    <span className="conv-name">
                      {userProfile?.security?.lockedChatIds?.includes(data.id) && '🔒 '}
                      {type === 'group' ? data.name : data.otherUser ? nameOf(data.otherUser) : 'Unknown'}
                    </span>
                    <span className="conv-time">{data.mutedFor?.[user?.uid] && <em className="conv-muted" title="Muted">🔕</em>}{formatTimestamp(data.lastMessageAt)}</span>
                  </div>
                  <div className="conv-bottom">
                    <span className="conv-last-msg">
                      {data.lastMessage
                        ? `${data.lastMessage.senderId === user.uid ? 'You: ' : (type === 'group' && data.lastMessage.senderName ? `${String(data.lastMessage.senderName).split(' ')[0]}: ` : '')}${data.lastMessage.type === 'text' ? truncate(previewText(listText(data, type)), 34) : kindLabel(data.lastMessage)}`
                        : 'Say something!'}
                    </span>
                    {(data.unreadCount?.[user?.uid] || 0) > 0 && (
                      <span className="conv-unread-badge">{data.unreadCount[user.uid]}</span>
                    )}
                  </div>
                </div>
              </button>
            )
          })}
        </div>

        <button type="button" className="fab" aria-label="New chat" onClick={() => setShowNewChat(true)}><IconPencil size={24} /></button>
        </>
        )}

        <nav className="sidebar-bottom-nav" aria-label="Main">
          <button type="button" className={`bottom-nav-btn ${mainTab === 'chats' ? 'active' : ''}`} onClick={() => setMainTab('chats')}>
            <span className="bottom-nav-icon"><IconChat />{totalUnreadCount > 0 && <span className="bottom-nav-badge">{totalUnreadCount}</span>}</span>
            <span>Chats</span>
          </button>
          <button type="button" className={`bottom-nav-btn ${mainTab === 'updates' ? 'active' : ''}`} onClick={() => setMainTab('updates')}>
            <span className="bottom-nav-icon"><IconUpdates />{unseenOwnerIds.size > 0 && <span className="bottom-nav-dot" />}</span>
            <span>Updates</span>
          </button>
          <button type="button" className="bottom-nav-btn" onClick={() => setShowRooms(true)}>
            <span className="bottom-nav-icon"><IconCompass /></span>
            <span>Explore</span>
          </button>
          <button type="button" className="bottom-nav-btn" onClick={() => setShowProfile(true)}>
            <span className="bottom-nav-icon"><IconUser /></span>
            <span>You</span>
          </button>
        </nav>
      </aside>

      <main className="chat-main">
        <ConnectionBanner state={connState} className="in-main" />
        <WalkBar onArrived={(w) => sendTextMessage([user.uid, w.watcherId].sort().join('_'), user.uid, w.watcherId, '✅ I arrived safe. Thanks for watching out for me.').catch(() => {})} />
        {activeChat ? (
          activeChat.type === 'dm' ? (
            <MessageArea
              conversationId={liveActiveChatData.id}
              conv={liveActiveChatData}
              otherUser={liveActiveChatData.otherUser}
              disappearingDuration={liveActiveChatData.disappearingDuration}
              isBlocked={userProfile?.blockedUsers?.includes(liveActiveChatData.otherUser?.uid)}
              pinnedMessage={liveActiveChatData.pinnedMessage}
              isMuted={!!liveActiveChatData.mutedFor?.[user.uid]}
              isLocked={userProfile?.security?.lockedChatIds?.includes(liveActiveChatData.id)}
              hasPinSet={!!userProfile?.security?.pinHash}
              onToggleLock={async () => {
                const locked = userProfile?.security?.lockedChatIds?.includes(liveActiveChatData.id)
                await (locked ? unlockChat : lockChat)(user.uid, liveActiveChatData.id)
                await refreshProfile()
              }}
              onStartCall={handleStartCall}
              onBackToSidebar={() => setSidebarOpen(true)}
              onExitChat={() => setActiveChat(null)}
            />
          ) : (
            <GroupMessageArea
              group={liveActiveChatData}
              isLocked={userProfile?.security?.lockedChatIds?.includes(liveActiveChatData.id)}
              hasPinSet={!!userProfile?.security?.pinHash}
              onToggleLock={async () => {
                const locked = userProfile?.security?.lockedChatIds?.includes(liveActiveChatData.id)
                await (locked ? unlockChat : lockChat)(user.uid, liveActiveChatData.id)
                await refreshProfile()
              }}
              onBackToSidebar={() => setSidebarOpen(true)}
              onExitChat={() => setActiveChat(null)}
            />
          )
        ) : (
          <div className="chat-empty-state">
            <div className="empty-state-icon"><Mascot mood="love" size="7rem" /></div>
            <h2>Pick a chat or start a new one</h2>
            <p>Your conversations will appear here</p>
            <button
              className="auth-submit-btn"
              style={{ maxWidth: 200, margin: '0 auto' }}
              onClick={() => setShowNewChat(true)}
            >
              Start chatting
            </button>
          </div>
        )}
      </main>
    </div>
  )
}

export default ChatPage
