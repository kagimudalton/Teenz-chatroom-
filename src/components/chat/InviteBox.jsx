import toast from 'react-hot-toast'
import { useAuth } from '../../features/auth/AuthContext.jsx'
import { inviteLink, shareInvite } from '../../services/inviteService.js'

const InviteBox = () => {
  const { userProfile } = useAuth()
  const go = async () => {
    const r = await shareInvite(userProfile?.username)
    if (r === 'copied') toast.success('Invite link copied')
    else if (r === 'failed') toast.error('Could not share the link')
  }
  return (
    <div style={{ margin: '12px 0' }}>
      <h4>🔗 Invite friends</h4>
      <p style={{ fontSize: '.8rem', color: 'var(--text-secondary)', wordBreak: 'break-all' }}>{inviteLink(userProfile?.username)}</p>
      <button type="button" className="auth-submit-btn" onClick={go}>Share my invite link</button>
    </div>
  )
}

export default InviteBox
