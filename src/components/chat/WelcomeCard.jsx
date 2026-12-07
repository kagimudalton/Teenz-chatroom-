import toast from 'react-hot-toast'
import Mascot from '../ui/Mascot.jsx'
import { useAuth } from '../../features/auth/AuthContext.jsx'
import { shareInvite } from '../../services/inviteService.js'

/** Shown instead of an empty chat list so new users know what to do first. */
const WelcomeCard = ({ onRooms, onFind }) => {
  const { userProfile } = useAuth()
  const invite = async () => {
    const r = await shareInvite(userProfile?.username)
    if (r === 'copied') toast.success('Invite link copied. Paste it to your friends!')
    else if (r === 'failed') toast.error('Could not share the link')
  }
  const btn = { display: 'block', width: '100%', textAlign: 'left', padding: '12px 14px', borderRadius: 14, background: 'rgba(255,255,255,.07)', border: '1px solid var(--border)', marginTop: 8 }
  return (
    <div style={{ padding: 16 }}>
      <div style={{ textAlign: 'center' }}><Mascot mood="happy" size="5rem" /></div>
      <h3>Welcome to Teenz 👋</h3>
      <p style={{ color: 'var(--text-secondary)', fontSize: '.88rem', margin: '6px 0 4px' }}>Three quick ways to find people:</p>
      <button style={btn} onClick={onRooms}>🏠 <b>Join a room</b><small style={{ display: 'block', color: 'var(--text-muted)' }}>Meet people who like the same things</small></button>
      <button style={btn} onClick={invite}>🔗 <b>Invite your friends</b><small style={{ display: 'block', color: 'var(--text-muted)' }}>Share your link, they land straight in your chat</small></button>
      <button style={btn} onClick={onFind}>🔎 <b>Find by username or email</b><small style={{ display: 'block', color: 'var(--text-muted)' }}>If a friend told you theirs</small></button>
    </div>
  )
}

export default WelcomeCard
