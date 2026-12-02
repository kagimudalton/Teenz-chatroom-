import { useEffect, useState } from 'react'
import { getOrCreateConversation } from '../../services/chatService.js'
import { lookupUserByUsername, saveContact, renameContact, removeContact, getUserProfile } from '../../services/contactsService.js'
import { useAuth } from '../../features/auth/AuthContext.jsx'
import { useContacts } from '../../features/contacts/ContactsContext.jsx'
import UserAvatar from '../ui/UserAvatar.jsx'
import ImportContacts from './ImportContacts.jsx'
import { lookupByEmail } from '../../services/findService.js'
import toast from 'react-hot-toast'

// Private contacts: you can only chat with people you saved, and you find people by their EXACT username.
const NewChatModal = ({ onClose, onStartConversation }) => {
  const { user } = useAuth()
  const { contacts } = useContacts()
  const [tab, setTab] = useState('contacts') // contacts | add
  const [profiles, setProfiles] = useState({})
  const [filter, setFilter] = useState('')
  const [starting, setStarting] = useState(null)
  const [editing, setEditing] = useState(null) // uid being renamed
  const [editName, setEditName] = useState('')

  // add-contact state
  const [username, setUsername] = useState('')
  const [found, setFound] = useState(null)
  const [notFound, setNotFound] = useState(false)
  const [looking, setLooking] = useState(false)
  const [customName, setCustomName] = useState('')
  const [saving, setSaving] = useState(false)

  // load profiles of saved contacts
  useEffect(() => {
    const missing = Object.keys(contacts).filter((id) => !profiles[id])
    if (missing.length === 0) return
    let cancelled = false
    Promise.all(missing.map((id) => getUserProfile(id))).then((list) => {
      if (cancelled) return
      setProfiles((prev) => { const next = { ...prev }; list.forEach((p) => { next[p.uid] = p }); return next })
    })
    return () => { cancelled = true }
  }, [contacts]) // eslint-disable-line react-hooks/exhaustive-deps

  const list = Object.values(contacts)
    .map((c) => ({ ...c, profile: profiles[c.uid] }))
    .filter((c) => c.profile)
    .map((c) => ({ ...c, display: c.customName || c.profile.username || 'User' }))
    .filter((c) => c.display.toLowerCase().includes(filter.trim().toLowerCase()))
    .sort((a, b) => a.display.localeCompare(b.display))

  const startChat = async (profile) => {
    setStarting(profile.uid)
    try {
      const convId = await getOrCreateConversation(user.uid, profile.uid)
      onStartConversation(convId, profile)
    } catch (err) {
      console.error('startChat failed:', err)
      toast.error(`Could not start chat: ${err?.code || err?.message || 'unknown error'}`, { id: 'start-chat-error' })
    } finally {
      setStarting(null)
    }
  }

  const handleLookup = async (e) => {
    e?.preventDefault()
    setFound(null); setNotFound(false)
    if (username.trim().length < 3) { toast.error('Type the full username or email'); return }
    setLooking(true)
    try {
      const result = username.includes('@') ? await lookupByEmail(username, user.uid) : await lookupUserByUsername(username, user.uid)
      if (result) { setFound(result); setCustomName(result.username || '') } else setNotFound(true)
    } catch {
      toast.error('Lookup failed. Check your connection.')
    } finally {
      setLooking(false)
    }
  }

  const handleSave = async (thenChat) => {
    if (!found) return
    setSaving(true)
    try {
      const name = customName.trim() === found.username ? '' : customName.trim()
      await saveContact(user.uid, found.uid, name)
      setProfiles((p) => ({ ...p, [found.uid]: found }))
      toast.success(`${customName.trim() || found.username} saved 🎉`)
      if (thenChat) { await startChat(found) } else { setFound(null); setUsername(''); setTab('contacts') }
    } catch {
      toast.error('Could not save contact')
    } finally {
      setSaving(false)
    }
  }

  const handleRename = async (uid) => {
    try {
      await renameContact(user.uid, uid, editName)
      setEditing(null)
      toast.success('Name updated')
    } catch { toast.error('Could not rename') }
  }

  const handleRemove = async (uid, display) => {
    if (!window.confirm(`Remove ${display} from your contacts? You will no longer see their status.`)) return
    try { await removeContact(user.uid, uid); toast.success('Contact removed') } catch { toast.error('Could not remove') }
  }

  const alreadySaved = found && contacts[found.uid]

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>{tab === 'contacts' ? 'Contacts' : tab === 'import' ? 'Import contacts' : 'Add contact'}</h2>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>

        <div className="contacts-tabs">
          <button className={tab === 'contacts' ? 'active' : ''} onClick={() => setTab('contacts')}>My contacts ({Object.keys(contacts).length})</button>
          <button className={tab === 'add' ? 'active' : ''} onClick={() => setTab('add')}>＋ Add new</button>
          <button className={tab === 'import' ? 'active' : ''} onClick={() => setTab('import')}>📇 Import</button>
        </div>

        {tab === 'import' && <ImportContacts onDone={() => setTab('contacts')} />}

        {tab === 'contacts' && (
          <>
            {Object.keys(contacts).length > 0 && (
              <input className="search-input" type="text" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Search your contacts…" />
            )}
            <div className="search-results">
              {Object.keys(contacts).length === 0 && (
                <div className="search-empty">
                  <p>No contacts yet 👋</p>
                  <p style={{ fontSize: '0.8rem', marginTop: 6 }}>Ask a friend for their exact username, then tap “Add new”.</p>
                </div>
              )}
              {list.map((c) => (
                <div key={c.uid} className="contact-row">
                  {editing === c.uid ? (
                    <div className="contact-edit">
                      <input className="search-input" style={{ margin: 0 }} value={editName} onChange={(e) => setEditName(e.target.value)} maxLength={30} placeholder={c.profile.username} autoFocus />
                      <button className="contact-mini-btn primary" onClick={() => handleRename(c.uid)}>Save</button>
                      <button className="contact-mini-btn" onClick={() => setEditing(null)}>✕</button>
                    </div>
                  ) : (
                    <>
                      <button className="contact-main" onClick={() => startChat(c.profile)} disabled={starting === c.uid}>
                        <UserAvatar user={c.profile} size={42} />
                        <div className="result-info">
                          <span className="result-name">{c.display}</span>
                          {c.customName && <span className="result-bio">@{c.profile.username}</span>}
                        </div>
                        <span className="result-action">{starting === c.uid ? '…' : 'Chat →'}</span>
                      </button>
                      <button className="contact-mini-btn" title="Rename" onClick={() => { setEditing(c.uid); setEditName(c.customName || '') }}>✏️</button>
                      <button className="contact-mini-btn" title="Remove" onClick={() => handleRemove(c.uid, c.display)}>🗑️</button>
                    </>
                  )}
                </div>
              ))}
            </div>
          </>
        )}

        {tab === 'add' && (
          <div className="contact-add">
            <p className="contact-hint">Type your friend’s <b>exact username</b>. For privacy, people can’t be browsed or searched.</p>
            <form onSubmit={handleLookup} style={{ display: 'flex', gap: 8 }}>
              <input className="search-input" style={{ margin: 0, flex: 1 }} type="text" value={username} onChange={(e) => { setUsername(e.target.value); setNotFound(false) }} placeholder="Exact username or email" autoFocus autoCapitalize="none" />
              <button type="submit" className="contact-mini-btn primary" disabled={looking}>{looking ? '…' : 'Find'}</button>
            </form>
            {notFound && <div className="search-empty">No user with that exact username.</div>}
            {found && (
              <div className="contact-found">
                <UserAvatar user={found} size={56} />
                <div className="result-name" style={{ marginTop: 8 }}>{found.username}</div>
                {found.bio && <div className="result-bio">{found.bio}</div>}
                {alreadySaved ? (
                  <>
                    <p className="contact-hint">Already in your contacts.</p>
                    <button className="auth-submit-btn" onClick={() => startChat(found)}>Chat →</button>
                  </>
                ) : (
                  <>
                    <label className="contact-label">Save as (only you see this)</label>
                    <input className="search-input" style={{ margin: 0 }} value={customName} onChange={(e) => setCustomName(e.target.value)} maxLength={30} />
                    <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                      <button className="back-btn" onClick={() => handleSave(false)} disabled={saving}>Save</button>
                      <button className="auth-submit-btn" onClick={() => handleSave(true)} disabled={saving}>Save &amp; chat</button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

export default NewChatModal
