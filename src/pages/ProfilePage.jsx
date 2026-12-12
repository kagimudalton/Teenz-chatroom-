import { useState, useRef } from 'react'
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
  const [username, setUsername] = useState(userProfile?.username || '')
  const [bio, setBio] = useState(userProfile?.bio || '')
  const [showLastSeen, setShowLastSeen] = useState(userProfile?.showLastSeen !== false)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const fileInputRef = useRef(null)
  const [showDoctor, setShowDoctor] = useState(false)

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

  const Section = ({ title, hint, children }) => (
    <section className="set-section">
      <h3 className="set-title">{title}</h3>
      {hint && <p className="set-hint">{hint}</p>}
      <div className="set-card">{children}</div>
    </section>
  )

  return (
    <div className="modal-overlay" onClick={onClose}>
      {showDoctor && <NotificationDoctor onClose={() => setShowDoctor(false)} />}
      <div className="modal-card profile-card set-sheet" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2>You</h2>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>

        <div className="profile-content">
          {/* Profile header */}
          <div className="set-hero">
            <div className="profile-avatar-wrap">
              <UserAvatar user={userProfile} size={96} showViewer={true} />
              <button className="change-photo-btn" onClick={() => fileInputRef.current?.click()} disabled={uploading}>
                {uploading ? '⏳' : '📷'}
              </button>
            </div>
            <input ref={fileInputRef} type="file" accept="image/*" onChange={handlePhotoChange} style={{ display: 'none' }} />
            <div className="set-hero-name">{userProfile?.username || 'You'}</div>
            <p className="profile-email">{user?.email}</p>
          </div>

          <Section title="Profile">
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
            <button className="auth-submit-btn" onClick={handleSave} disabled={saving}>
              {saving ? <span className="btn-spinner" /> : 'Save changes'}
            </button>
          </Section>

          <Section title="Social battery">
            <SocialBattery />
          </Section>

          <Section title="Account">
            <AccountSwitcher />
            <InviteBox />
          </Section>

          <Section title="Privacy & security" hint="Your private chats are end-to-end encrypted.">
            <label className="checkbox-label">
              <input type="checkbox" checked={showLastSeen} onChange={e => setShowLastSeen(e.target.checked)} />
              <span className="checkmark" />
              Show last seen to others
            </label>
            <SecuritySettings />
            <E2EESettings />
            <FindMeSettings />
            <StatusPrivacy />
          </Section>

          <Section title="Language">
            <TranslateLang />
          </Section>

          <Section title="Notifications">
            <button type="button" className="auth-submit-btn" onClick={() => setShowDoctor(true)}>🩺 Fix notifications</button>
            <PhonePermissions />
            {isNativeApp() && (
              <button type="button" className="auth-submit-btn" onClick={async () => {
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
          </Section>

          <Section title="App">
            <InstallAppButton variant="settings" />
            {isNativeApp() && (
              <button type="button" className="auth-submit-btn" style={{ marginTop: 10 }} onClick={async () => {
                try {
                  const u = await checkForUpdate()
                  if (u) { toast.success(`Build ${u.build} found. Downloading…`); startUpdate(u.url) } else toast.success(`You have the newest version (build ${CURRENT_BUILD})`)
                } catch (e) { toast.error('Could not check for updates: ' + e.message) }
              }}>⬆️ Check for updates (build {CURRENT_BUILD})</button>
            )}
            <label className="checkbox-label" style={{ marginTop: 12 }}>
              <input type="checkbox" defaultChecked={isGreetingEnabled()} onChange={(e) => setGreetingEnabled(e.target.checked)} />
              <span className="checkmark" />
              Daily greeting (holidays, weekends, new week and month)
            </label>
            <div className="set-row-btns">
              <button type="button" className="set-chip-btn" onClick={() => window.dispatchEvent(new Event('teenz-preview-santa'))}>🎅 Preview Christmas</button>
              <button type="button" className="set-chip-btn" onClick={async () => { if (!(await speak('Ho ho ho! Merry Christmas from Teenz!'))) toast.error('This phone has no voice engine. Install or enable Text-to-speech in your phone settings.') }}>🔊 Voice greeting</button>
            </div>
          </Section>

          <Section title="Community">
            <AnnounceBox />
          </Section>

          <Section title="Danger zone">
            <button className="signout-btn" onClick={async () => { requestWipe(); try { await logout() } finally { window.location.reload() } }}>🚪 Sign out</button>
            <DeleteAccount />
          </Section>
        </div>
      </div>
    </div>
  )
}

export default ProfilePage
