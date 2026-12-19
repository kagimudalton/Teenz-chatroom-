import { useState, useRef, useEffect } from 'react'
import { pickNativeRingtone, setNativeRingtoneMode, getNativeRingtone, getNetNotice, setNetNotice, getNotifyPreview, setNotifyPreview } from '../services/nativeNotify.js'
import ThemePicker from '../components/ui/ThemePicker.jsx'
import { isRowShown, setRowShown } from '../services/rowPrefs.js'
import { RINGTONES, getRingtoneId, setRingtoneId, previewRingtone, saveCustomRingtone, removeCustomRingtone, getCustomRingtoneName, unlockAudio } from '../services/ringtoneService.js'
import { checkAnnouncer } from '../services/announceService.js'
import { getGlass, saveGlass, TEXT_SCALES, getTextScale, saveTextScale, getAnim, saveAnim } from '../services/themeService.js'
import { registerUsername, releaseUsername, lookupUserByUsername } from '../services/contactsService.js'
import { useAuth } from '../features/auth/AuthContext.jsx'
import { doc, updateDoc } from 'firebase/firestore'
import { db } from '../services/firebase.js'
import { uploadAvatar } from '../services/cloudinaryService.js'
import { updateProfile } from 'firebase/auth'
import { auth } from '../services/firebase.js'
import UserAvatar from '../components/ui/UserAvatar.jsx'
import AccountSwitcher from '../components/chat/AccountSwitcher.jsx'
import SecuritySettings from '../components/chat/SecuritySettings.jsx'
import InstallAppButton from '../components/ui/InstallAppButton.jsx'
import toast from 'react-hot-toast'
import { registerPush, sendTestPush } from '../services/pushService.js'
import AnnounceBox from '../components/chat/AnnounceBox.jsx'
import TranslateLang from '../components/chat/TranslateLang.jsx'
import E2EESettings from '../components/chat/E2EESettings.jsx'
import InviteBox from '../components/chat/InviteBox.jsx'
import FindMeSettings from '../components/chat/FindMeSettings.jsx'
import DeleteAccount from '../components/chat/DeleteAccount.jsx'
import { checkForUpdate, startUpdate, CURRENT_BUILD } from '../services/updateService.js'
import { isNativeApp } from '../utils/platform.js'
import { isGreetingEnabled, setGreetingEnabled } from '../services/holidayService.js'
import StatusPrivacy from '../components/chat/StatusPrivacy.jsx'
import NotificationDoctor from '../components/chat/NotificationDoctor.jsx'
import PhonePermissions from '../components/chat/PhonePermissions.jsx'
import SocialBattery from '../components/chat/SocialBattery.jsx'
import { requestWipe } from '../utils/wipeLocal.js'
import { speak } from '../components/ui/DailyGreeting.jsx'

const ProfilePage = ({ onClose }) => {
  const { user, userProfile, refreshProfile, logout } = useAuth()
  const [netNotice, setNetNoticeState] = useState(getNetNotice())
  const [username, setUsername] = useState(userProfile?.username || '')
  const [bio, setBio] = useState(userProfile?.bio || '')
  const [showLastSeen, setShowLastSeen] = useState(userProfile?.showLastSeen !== false)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const fileInputRef = useRef(null)
  const [showDoctor, setShowDoctor] = useState(false)
  const [showTheme, setShowTheme] = useState(false)
  const [page, setPage] = useState(null)
  const [dev, setDev] = useState(false)
  const [ring, setRing] = useState(getRingtoneId())
  const [customName, setCustomName] = useState(getCustomRingtoneName())
  const ringFileRef = useRef(null)
  const [nativeRing, setNativeRing] = useState({ mode: 'default', name: '' })
  useEffect(() => { if (isNativeApp()) getNativeRingtone().then(setNativeRing) }, [])
  const [showLyra, setShowLyra] = useState(isRowShown('lyra'))
  const [showHub, setShowHub] = useState(isRowShown('hub'))
  const [preview, setPreviewState] = useState(getNotifyPreview())
  const [glass, setGlassState] = useState(getGlass())
  const [scale, setScaleState] = useState(getTextScale())
  const [anim, setAnimState] = useState(getAnim())
  useEffect(() => { checkAnnouncer().then((r) => setDev(!!r?.admin)).catch(() => {}) }, [])
  const toggleLastSeen = async (on) => {
    setShowLastSeen(on)
    try { await updateDoc(doc(db, 'users', user.uid), { showLastSeen: on }); refreshProfile() } catch { toast.error('Could not save this') }
  }

  const handleSave = async () => {
    if (!username.trim()) { toast.error('Username cannot be empty'); return }
    if (username.length < 3) { toast.error('Username must be at least 3 characters'); return }
    setSaving(true)
    try {
      const oldName = userProfile?.username
      const newName = username.trim()
      // claim the name first: if somebody else already has it, nothing else changes
      const taken = await lookupUserByUsername(newName, user.uid)
      if (taken) { toast.error('That username is already taken'); setSaving(false); return }
      await registerUsername(user.uid, newName)
      await updateDoc(doc(db, 'users', user.uid), {
        username: newName,
        bio: bio.trim(),
        showLastSeen,
      })
      await updateProfile(auth.currentUser, { displayName: newName })
      if (oldName && oldName.trim().toLowerCase() !== newName.toLowerCase()) await releaseUsername(oldName)
      await refreshProfile()
      toast.success('Profile updated! ✅')
      onClose()
    } catch (err) {
      console.warn('Profile save failed', err)
      toast.error(err?.code === 'permission-denied' ? 'The database refused this. Publish the latest firestore.rules in Firebase, then try again.' : 'Failed to save profile')
    } finally {
      setSaving(false)
    }
  }

  const handlePhotoChange = async (e) => {
    const file = e.target.files[0]
    if (!file) return
    setUploading(true)
    try {
      const photoURL = await uploadAvatar(file)
      await updateDoc(doc(db, 'users', user.uid), { photoURL })
      await updateProfile(auth.currentUser, { photoURL })
      await refreshProfile()
      toast.success('Profile photo updated! 📸')
    } catch (err) {
      toast.error(err.message)
    } finally {
      setUploading(false)
      e.target.value = ''
    }
  }

  const Card = ({ title, hint, children }) => (
    <section className="set-section">
      {title && <h3 className="set-title">{title}</h3>}
      {hint && <p className="set-hint">{hint}</p>}
      <div className="set-card">{children}</div>
    </section>
  )
  const Chips = ({ value, onPick, items }) => (
    <div className="set-row-btns">
      {items.map(([id, label]) => <button key={id} type="button" className={`set-chip-btn ${value === id ? 'active' : ''}`} onClick={() => onPick(id)}>{label}</button>)}
    </div>
  )
  const Toggle = ({ label, sub, checked, onChange }) => (
    <label className="set-toggle">
      <span>{label}{sub && <small>{sub}</small>}</span>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  )

  const groups = [
    { name: 'You', items: [
      { id: 'profile', icon: '👤', title: 'Profile', sub: userProfile?.bio || 'Name, photo and bio' },
      { id: 'battery', icon: '🔋', title: 'Social battery', sub: 'Tell people how much energy you have' },
      { id: 'accounts', icon: '👥', title: 'Accounts and invites', sub: 'Switch accounts, invite friends' },
    ] },
    { name: 'Safety', items: [
      { id: 'privacy', icon: '🛡️', title: 'Privacy and security', sub: 'Last seen, locked chats, encryption, who sees your status' },
    ] },
    { name: 'App', items: [
      { id: 'notifications', icon: '🔔', title: 'Notifications', sub: 'Alerts, previews, fixes and tests' },
      { id: 'appearance', icon: '🎨', title: 'Appearance', sub: 'Theme, glass, text size and motion' },
      { id: 'language', icon: '🌐', title: 'Language', sub: 'Translation language' },
      { id: 'app', icon: '📱', title: 'App and updates', sub: `Build ${CURRENT_BUILD}` },
    ] },
    ...(dev ? [{ name: 'Community', items: [{ id: 'community', icon: '📣', title: 'Post as Amiko Team', sub: 'Messages and statuses to everyone' }] }] : []),
  ]
  const titleOf = (id) => groups.flatMap((g) => g.items).find((x) => x.id === id)?.title || (id === 'danger' ? 'Sign out and delete' : 'Settings')

  const pages = {
    profile: (
      <>
        <div className="set-hero">
          <div className="profile-avatar-wrap">
            <UserAvatar user={userProfile} size={96} showViewer={true} />
            <button className="change-photo-btn" onClick={() => fileInputRef.current?.click()} disabled={uploading}>{uploading ? '⏳' : '📷'}</button>
          </div>
          <p className="profile-email">{user?.email}</p>
        </div>
        <Card>
          <div className="form-group">
            <label>Username</label>
            <input type="text" value={username} onChange={e => setUsername(e.target.value)} placeholder="Your username" maxLength={20} />
            <span className="form-hint">{username.length}/20 chars</span>
          </div>
          <div className="form-group">
            <label>Bio</label>
            <textarea className="bio-input" value={bio} onChange={e => setBio(e.target.value)} placeholder="Tell people about yourself..." maxLength={100} rows={3} />
            <span className="form-hint">{bio.length}/100 chars</span>
          </div>
          <button className="auth-submit-btn" onClick={handleSave} disabled={saving}>{saving ? <span className="btn-spinner" /> : 'Save changes'}</button>
        </Card>
      </>
    ),
    battery: <Card><SocialBattery /></Card>,
    accounts: <><Card title="Accounts"><AccountSwitcher /></Card><Card title="Invite friends"><InviteBox /></Card></>,
    privacy: (
      <>
        <Card title="Who sees what" hint="Your private chats are end-to-end encrypted.">
          <Toggle label="Show last seen to others" checked={showLastSeen} onChange={toggleLastSeen} />
          <StatusPrivacy />
          <FindMeSettings />
        </Card>
        <Card title="Locks and PIN"><SecuritySettings /></Card>
        <Card title="Encryption"><E2EESettings /></Card>
      </>
    ),
    notifications: (
      <>
        <Card title="Call ringtone" hint="Pick the sound you hear when someone calls you while Amiko is open. Tap a tone to hear it.">
          <div className="ring-list">
            {RINGTONES.map((r) => (
              <button key={r.id} type="button" className={`ring-item ${ring === r.id ? 'on' : ''}`} onClick={() => { unlockAudio(); setRing(r.id); setRingtoneId(r.id); previewRingtone(r.id) }}>
                <span>{ring === r.id ? '●' : '○'}</span><b>{r.name}</b><i>▶</i>
              </button>
            ))}
            <button type="button" className={`ring-item ${ring === 'custom' ? 'on' : ''}`} disabled={!customName} onClick={() => { unlockAudio(); setRing('custom'); setRingtoneId('custom'); previewRingtone('custom') }}>
              <span>{ring === 'custom' ? '●' : '○'}</span><b>🎵 {customName || 'My music (none picked yet)'}</b><i>▶</i>
            </button>
          </div>
          <input ref={ringFileRef} type="file" accept="audio/*" style={{ display: 'none' }} onChange={async (e) => {
            const f = e.target.files[0]; e.target.value = ''
            if (!f) return
            if (await saveCustomRingtone(f)) { setCustomName(getCustomRingtoneName()); setRing('custom'); previewRingtone('custom'); toast.success('Your music is now your ringtone 🎵') }
            else toast.error('Pick an audio file under 20 MB')
          }} />
          <div className="set-row-btns">
            <button type="button" className="set-chip-btn" onClick={() => ringFileRef.current?.click()}>🎵 {customName ? 'Change my music' : 'Use my own music'}</button>
            {customName && <button type="button" className="set-chip-btn" onClick={async () => { await removeCustomRingtone(); setCustomName(''); setRing(getRingtoneId()) }}>Remove</button>}
          </div>
          {isNativeApp() && (
            <>
              <div className="ring-sub">When Amiko is closed</div>
              <div className="set-row-btns">
                <button type="button" className={`set-chip-btn ${nativeRing.mode !== 'custom' ? 'active' : ''}`} onClick={() => { setNativeRingtoneMode('default'); setNativeRing((r) => ({ ...r, mode: 'default' })) }}>Phone's ring</button>
                <button type="button" className={`set-chip-btn ${nativeRing.mode === 'custom' ? 'active' : ''}`} onClick={async () => {
                  try { const r = await pickNativeRingtone(); if (r) { setNativeRing({ mode: 'custom', name: r.name }); toast.success('Calls will ring with your music, even when Amiko is closed 🎵') } }
                  catch (e) { toast.error(e.message) }
                }}>🎵 {nativeRing.name ? nativeRing.name.slice(0, 22) : 'Pick my music'}</button>
              </div>
              <small className="ring-note">The tones above play while Amiko is open. The row above is for calls that arrive when it is closed.</small>
            </>
          )}
        </Card>
        <Card title="Fix and test">
          <button type="button" className="auth-submit-btn" onClick={() => setShowDoctor(true)}>🩺 Fix notifications</button>
          {isNativeApp() && (
            <button type="button" className="auth-submit-btn" style={{ marginTop: 10 }} onClick={async () => {
              const r = await registerPush(user.uid)
              if (r === 'ok') toast.success('Notifications are on for this phone'); else toast.error(r, { duration: 9000 })
            }}>🔔 Turn on notifications</button>
          )}
          <button type="button" className="auth-submit-btn" style={{ marginTop: 10 }} onClick={async () => {
            try {
              const r = await sendTestPush()
              if (r.problem) toast.error(r.problem, { duration: 10000 })
              else if (r.errors?.length) toast.error(`Sent ${r.sent}/${r.phones}. Google said: ${r.errors[0]}`, { duration: 12000 })
              else toast.success(`Test sent to ${r.sent} phone(s)${r.removedOld ? `, cleaned ${r.removedOld} old one(s)` : ''}. Close the app now: it should arrive in a few seconds.`, { duration: 8000 })
            } catch (e) { toast.error('Test failed: ' + e.message, { duration: 12000 }) }
          }}>🧪 Send me a test notification</button>
        </Card>
        <Card title="What alerts show">
          <Toggle label="Show message text in alerts" sub="Off: alerts only say “New message”. Good when others can see your screen." checked={preview} onChange={(v) => { setPreviewState(v); setNotifyPreview(v) }} />
          {isNativeApp() && <Toggle label="“Checking for new messages…” notice" sub="Shows briefly when your connection comes back and Amiko is closed." checked={netNotice} onChange={(v) => { setNetNoticeState(v); setNetNotice(v) }} />}
        </Card>
        <Card title="Phone permissions"><PhonePermissions /></Card>
      </>
    ),
    appearance: (
      <>
        <Card title="Look">
          <button type="button" className="auth-submit-btn" onClick={() => setShowTheme(true)}>🎨 Theme, colour and dark or light</button>
        </Card>
        <Card title="Glass effect" hint="The frosted, see-through look on bars and sheets. Turn it off to save battery on older phones.">
          <Chips value={glass} onPick={(v) => { setGlassState(v); saveGlass(v) }} items={[['on', 'Full'], ['soft', 'Soft'], ['off', 'Off']]} />
        </Card>
        <Card title="Text size" hint="Makes everything in Amiko bigger or smaller.">
          <Chips value={scale} onPick={(v) => { setScaleState(v); saveTextScale(v) }} items={TEXT_SCALES.map((t) => [t.id, t.label])} />
        </Card>
        <Card title="Motion" hint="How much the app moves. Off stops all animation.">
          <Chips value={anim} onPick={(v) => { setAnimState(v); saveAnim(v) }} items={[['full', 'Full'], ['calm', 'Calm'], ['off', 'Off']]} />
        </Card>
        <Card title="Chat list" hint="Choose which built-in chats appear at the top of your chats.">
          <Toggle label="Lyra (AI helper)" checked={showLyra} onChange={(v) => { setShowLyra(v); setRowShown('lyra', v) }} />
          {dev && <Toggle label="Amiko Hub (developer)" checked={showHub} onChange={(v) => { setShowHub(v); setRowShown('hub', v) }} />}
        </Card>
        <Card title="Greetings">
          <Toggle label="Daily greeting" sub="Holidays, weekends, new week and month" checked={isGreetingEnabled()} onChange={(v) => setGreetingEnabled(v)} />
          <div className="set-row-btns">
            <button type="button" className="set-chip-btn" onClick={() => window.dispatchEvent(new Event('teenz-preview-santa'))}>🎅 Preview Christmas</button>
            <button type="button" className="set-chip-btn" onClick={async () => { if (!(await speak('Ho ho ho! Merry Christmas from Amiko!'))) toast.error('This phone has no voice engine. Install or enable Text-to-speech in your phone settings.') }}>🔊 Hear the greeting</button>
          </div>
        </Card>
      </>
    ),
    language: <Card><TranslateLang /></Card>,
    app: (
      <Card>
        <InstallAppButton variant="settings" />
        <button type="button" className="auth-submit-btn" style={{ marginTop: 10 }} onClick={() => { onClose(); setTimeout(() => window.dispatchEvent(new Event('amiko:tour')), 250) }}>🧭 Take a quick tour</button>
        {isNativeApp() && (
          <button type="button" className="auth-submit-btn" style={{ marginTop: 10 }} onClick={async () => {
            try {
              const u = await checkForUpdate()
              if (u) { toast.success(`Build ${u.build} found. Downloading…`); startUpdate(u.url) } else toast.success(`You have the newest version (build ${CURRENT_BUILD})`)
            } catch (e) { toast.error('Could not check for updates: ' + e.message) }
          }}>⬆️ Check for updates (build {CURRENT_BUILD})</button>
        )}
      </Card>
    ),
    community: <AnnounceBox />,
    danger: (
      <Card title="Leaving">
        <button className="signout-btn" onClick={async () => { requestWipe(); try { await logout() } finally { window.location.reload() } }}>🚪 Sign out</button>
        <DeleteAccount />
      </Card>
    ),
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      {showDoctor && <NotificationDoctor onClose={() => setShowDoctor(false)} />}
      {showTheme && <ThemePicker onClose={() => setShowTheme(false)} />}
      <div className="modal-card profile-card set-sheet" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          {page ? <button type="button" className="hb set-back" aria-label="Back" onClick={() => setPage(null)}>‹</button> : null}
          <h2>{page ? titleOf(page) : 'Settings'}</h2>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>
        <input ref={fileInputRef} type="file" accept="image/*" onChange={handlePhotoChange} style={{ display: 'none' }} />

        <div className="profile-content">
          {!page ? (
            <div className="set-home">
              <button type="button" className="set-me" onClick={() => setPage('profile')}>
                <UserAvatar user={userProfile} size={64} />
                <span><b>{userProfile?.username || 'You'}</b><small>{user?.email}</small></span>
                <i>›</i>
              </button>
              {groups.map((g) => (
                <section className="set-group" key={g.name}>
                  <h3 className="set-title">{g.name}</h3>
                  <div className="set-list">
                    {g.items.map((it) => (
                      <button type="button" className="set-row" key={it.id} onClick={() => setPage(it.id)}>
                        <span className="set-row-ico">{it.icon}</span>
                        <span className="set-row-txt"><b>{it.title}</b><small>{it.sub}</small></span>
                        <i>›</i>
                      </button>
                    ))}
                  </div>
                </section>
              ))}
              <section className="set-group">
                <div className="set-list">
                  <button type="button" className="set-row danger" onClick={() => setPage('danger')}>
                    <span className="set-row-ico">🚪</span>
                    <span className="set-row-txt"><b>Sign out and delete</b><small>Leave this account or remove it</small></span>
                    <i>›</i>
                  </button>
                </div>
              </section>
            </div>
          ) : (
            <div className="set-page" key={page}>{pages[page]}</div>
          )}
        </div>
      </div>
    </div>
  )
}

export default ProfilePage
