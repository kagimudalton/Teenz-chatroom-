import { useState, useEffect } from 'react'
import { subscribeToStories } from '../services/storiesService.js'
import { cacheStoryMedia, pruneMediaCache } from '../services/mediaCache.js'
import { useAuth } from '../features/auth/AuthContext.jsx'
import { useContacts } from '../features/contacts/ContactsContext.jsx'

// You see your own stories + stories of people YOU saved (one-directional, like WhatsApp)
export const useStories = () => {
  const { user } = useAuth()
  const { contactIds, ready } = useContacts()
  const [storiesByUser, setStoriesByUser] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => { pruneMediaCache().catch(() => {}) }, [])

  useEffect(() => {
    if (!user || !ready) return
    const unsubscribe = subscribeToStories(user.uid, contactIds, (grouped) => {
      setStoriesByUser(grouped)
      cacheStoryMedia(grouped)
      setLoading(false)
    })
    return () => unsubscribe()
  }, [user, ready, contactIds])

  return { storiesByUser, loading }
}
