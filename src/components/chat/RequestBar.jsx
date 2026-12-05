import toast from 'react-hot-toast'
import { acceptRequest, declineRequest } from '../../services/chatService.js'
import { blockUser } from '../../services/userService.js'

/** Shown inside a chat that started as a message request. */
const RequestBar = ({ conv, myUid, otherName, otherUid, onGone, refreshProfile }) => {
  if (!conv?.pending) return null
  const mine = conv.requestFrom === myUid

  if (mine) {
    return (
      <div className="blocked-banner"><p>📨 Request sent. {otherName} can reply once they accept.{conv.requestSent ? ' You can send more after that.' : ''}</p></div>
    )
  }
  const run = async (fn, ok) => { try { await fn(); toast.success(ok) } catch { toast.error('Something went wrong, try again') } }
  return (
    <div className="blocked-banner">
      <p>📩 <b>{otherName}</b> wants to chat with you. They can't send more until you accept.</p>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
        <button onClick={() => run(() => acceptRequest(conv.id), 'Accepted')}>✅ Accept</button>
        <button onClick={() => run(async () => { await declineRequest(conv.id); onGone?.() }, 'Declined')}>🗑 Decline</button>
        <button onClick={() => run(async () => { await blockUser(myUid, otherUid); await refreshProfile?.(); await declineRequest(conv.id); onGone?.() }, 'Blocked')}>🚫 Block</button>
      </div>
    </div>
  )
}

export default RequestBar
