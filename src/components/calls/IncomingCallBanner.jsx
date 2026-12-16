import { useEffect, useState } from 'react'
import { startRingtone, stopRingtone } from '../../services/ringtoneService.js'
import { cancelNativeRing } from '../../services/nativeNotify.js'
import UserAvatar from '../ui/UserAvatar.jsx'
import { PhoneAcceptIcon, PhoneDeclineIcon } from './CallIcons.jsx'
import { useContacts } from '../../features/contacts/ContactsContext.jsx'

const IncomingCallBanner = ({ call, callerUser, onAccept, onReject }) => {
  const { nameOf } = useContacts()
  const [visible, setVisible] = useState(false)
  const [timeLeft, setTimeLeft] = useState(30)

  useEffect(() => {
    setTimeout(() => setVisible(true), 50)
    cancelNativeRing()
    startRingtone()

    const timer = setInterval(() => {
      setTimeLeft(t => {
        if (t <= 1) {
          stopRingtone()
          onReject('timeout')
          return 0
        }
        return t - 1
      })
    }, 1000)

    return () => {
      clearInterval(timer)
      stopRingtone()
    }
  }, [])

  const handleAccept = () => {
    stopRingtone()
    onAccept()
  }

  const handleReject = () => {
    stopRingtone()
    onReject('declined')
  }

  return (
    <div className={`incoming-full ${visible ? 'visible' : ''}`}>
      {callerUser?.photoURL && <div className="call-backdrop" style={{ backgroundImage: `url(${callerUser.photoURL})` }} />}
      <div className="incoming-top">
        <span className="incoming-kind">{call.type === 'video' ? '📹 Amiko video call' : '📞 Amiko voice call'}</span>
        <h2>{callerUser ? nameOf(callerUser) : 'Someone'}</h2>
        <p>is calling you… <small>{timeLeft}s</small></p>
      </div>
      <div className="call-avatar-wrap waiting big">
        <i /><i /><i />
        <div className="call-avatar-ring"><UserAvatar user={callerUser} size={150} /></div>
      </div>
      <div className="incoming-actions">
        <div className="incoming-call-action-group">
          <button className="reject-call-btn big" onClick={handleReject} title="Decline"><PhoneDeclineIcon /></button>
          <span className="incoming-call-action-label">Decline</span>
        </div>
        <div className="incoming-call-action-group">
          <button className="accept-call-btn big" onClick={handleAccept} title="Accept"><PhoneAcceptIcon /></button>
          <span className="incoming-call-action-label">Accept</span>
        </div>
      </div>
    </div>
  )
}

export default IncomingCallBanner
