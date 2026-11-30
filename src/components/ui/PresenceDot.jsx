import { useEffect, useState } from 'react'
import { subscribeToUserStatus } from '../../services/userService.js'

// Green dot that is only shown while that person is genuinely online
const PresenceDot = ({ uid }) => {
  const [online, setOnline] = useState(false)
  useEffect(() => {
    if (!uid) return
    return subscribeToUserStatus(uid, (s) => setOnline(!!s.isOnline))
  }, [uid])
  return online ? <span className="online-dot" /> : null
}

export default PresenceDot
