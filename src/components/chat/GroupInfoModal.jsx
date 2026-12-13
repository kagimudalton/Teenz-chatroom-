import { useState, useEffect } from 'react'
import { setGroupPhoto, getMemberProfiles, removeGroupMember, promoteToAdmin, demoteFromAdmin, addGroupMember, leaveGroup } from '../../services/groupService.js'
import { useContacts } from '../../features/contacts/ContactsContext.jsx'
import { getUserProfile } from '../../services/contactsService.js'
import UserAvatar from '../ui/UserAvatar.jsx'
import toast from 'react-hot-toast'
import { checkAnnouncer, setRoomPhoto } from '../../services/announceService.js'
import { uploadToCloudinary } from '../../services/cloudinaryService.js'

const GroupInfoModal = ({ group, currentUserId, onClose, onLeft }) => {
  const [members, setMembers] = useState([])
  const [loading, setLoading] = useState(true)
  const [showAddMember, setShowAddMember] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const { contacts, nameOf } = useContacts()
  const [contactProfiles, setContactProfiles] = useState([])

  const isAdmin = (group.admins || []).includes(currentUserId)
  const [isDev, setIsDev] = useState(false)
  const [photo, setPhoto] = useState(group.photoURL || '')
  const [photoBusy, setPhotoBusy] = useState(false)
  useEffect(() => { if (group.isPublic) checkAnnouncer().then((r) => setIsDev(!!r?.admin)).catch(() => {}) }, [group.isPublic])
  const canPhoto = group.isPublic ? isDev : isAdmin
  const pickPhoto = async (e) => {
    const f = e.target.files[0]; e.target.value = ''
    if (!f) return
    setPhotoBusy(true)
    try {
      if (group.isPublic) { const url = await uploadToCloudinary(f, 'image'); await setRoomPhoto(group.id, url); setPhoto(url) }
      else setPhoto(await setGroupPhoto(group.id, f))
      toast.success('Picture updated')
    } catch (err) { toast.error(err.message || 'Could not change the picture') } finally { setPhotoBusy(false) }
  }

  useEffect(() => {
    loadMembers()
  }, [group.members, group.admins])

  const loadMembers = async () => {
    setLoading(true)
    const profiles = await getMemberProfiles(group.members || [])
    setMembers(profiles)
    setLoading(false)
  }

  useEffect(() => {
    let cancelled = false
    Promise.all(Object.keys(contacts).map(getUserProfile)).then((list) => { if (!cancelled) setContactProfiles(list) })
    return () => { cancelled = true }
  }, [contacts])

  const handleSearch = (term) => setSearchTerm(term)
  const searchResults = contactProfiles
    .filter(r => !(group.members || []).includes(r.uid))
    .filter(r => nameOf(r).toLowerCase().includes(searchTerm.trim().toLowerCase()))

  const handleAddMember = async (userId) => {
    try {
      await addGroupMember(group.id, userId)
      toast.success('Member added!')
      setShowAddMember(false)
      setSearchTerm('')
      loadMembers()
    } catch {
      toast.error('Failed to add member')
    }
  }

  const handleRemoveMember = async (userId, username) => {
    try {
      await removeGroupMember(group.id, userId)
      toast.success(`Removed ${username}`)
      loadMembers()
    } catch {
      toast.error('Failed to remove member')
    }
  }

  const handleToggleAdmin = async (userId, isCurrentlyAdmin) => {
    try {
      await (isCurrentlyAdmin ? demoteFromAdmin : promoteToAdmin)(group.id, userId)
      toast.success(isCurrentlyAdmin ? 'Removed as admin' : 'Made admin')
      loadMembers()
    } catch {
      toast.error('Failed to update admin status')
    }
  }

  const handleLeave = async () => {
    try {
      await leaveGroup(group.id, currentUserId)
      toast.success('Left group')
      onLeft?.()
      onClose()
    } catch {
      toast.error('Failed to leave group')
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Group info</h2>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>

        <div className="group-info-header">
          {photo ? (
            <img src={photo} className="group-info-photo" />
          ) : (
            <div className="group-info-photo-fallback">{group.name?.match(/\p{Extended_Pictographic}/u)?.[0] || '👥'}</div>
          )}
          {canPhoto && (
            <label className="set-chip-btn" style={{ cursor: 'pointer', margin: '8px auto 0', display: 'inline-block' }}>
              {photoBusy ? 'Uploading…' : '📷 Change picture'}
              <input type="file" accept="image/*" style={{ display: 'none' }} onChange={pickPhoto} disabled={photoBusy} />
            </label>
          )}
          <h3>{group.name}</h3>
          <p>{members.length} members</p>
        </div>

        {isAdmin && (
          <button className="add-account-btn" onClick={() => setShowAddMember(v => !v)}>
            {showAddMember ? '✕ Cancel' : '+ Add member'}
          </button>
        )}

        {showAddMember && (
          <div style={{ marginTop: 10 }}>
            <input
              type="text"
              className="lock-pin-input"
              style={{ letterSpacing: 'normal', fontSize: '0.9rem', textAlign: 'left' }}
              placeholder="Search your contacts..."
              value={searchTerm}
              onChange={(e) => handleSearch(e.target.value)}
              autoFocus
            />
            {searchResults.map(res => (
              <button key={res.uid} className="search-result-item" onClick={() => handleAddMember(res.uid)}>
                <UserAvatar user={res} size={38} />
                <div className="result-info">
                  <span className="result-name">{nameOf(res)}</span>
                </div>
                <span className="result-action">+ Add</span>
              </button>
            ))}
          </div>
        )}

        <h3 style={{ marginTop: 20, fontSize: '0.9rem', color: 'var(--text-secondary)' }}>Members</h3>
        {loading ? (
          <p className="account-switcher-email">Loading…</p>
        ) : (
          <div className="account-switcher-list">
            {members.map(member => {
              const memberIsAdmin = (group.admins || []).includes(member.uid)
              return (
                <div key={member.uid} className="account-switcher-item" style={{ cursor: 'default' }}>
                  <UserAvatar user={member} size={42} />
                  <div className="account-switcher-info">
                    <span className="account-switcher-name">
                      {nameOf(member)} {member.uid === currentUserId && '(You)'}
                    </span>
                    {memberIsAdmin && <span className="account-switcher-email">Admin</span>}
                  </div>
                  {isAdmin && member.uid !== currentUserId && (
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        className="account-switcher-remove"
                        style={{ width: 'auto', borderRadius: 8, padding: '0 8px', fontSize: '0.72rem' }}
                        onClick={() => handleToggleAdmin(member.uid, memberIsAdmin)}
                      >
                        {memberIsAdmin ? 'Demote' : 'Promote'}
                      </button>
                      <button
                        className="account-switcher-remove"
                        onClick={() => handleRemoveMember(member.uid, nameOf(member))}
                        title="Remove"
                      >✕</button>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}

        <button className="report-reason-cancel" style={{ marginTop: 16, color: '#ff6b6b' }} onClick={handleLeave}>
          🚪 Leave group
        </button>
      </div>
    </div>
  )
}

export default GroupInfoModal
