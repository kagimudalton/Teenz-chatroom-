import { createContext, useContext, useEffect, useMemo, useState, useCallback } from 'react'
import { useAuth } from '../auth/AuthContext.jsx'
import { subscribeToContacts, registerUsername } from '../../services/contactsService.js'
import { registerEmailIndex } from '../../services/findService.js'

const ContactsContext = createContext({
  contacts: {}, contactIds: new Set(), ready: false,
  isContact: () => false, nameOf: (u) => u?.username || 'User',
})

export const ContactsProvider = ({ children }) => {
  const { user, userProfile } = useAuth()
  const [contacts, setContacts] = useState({})
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (!user) { setContacts({}); setReady(false); return }
    return subscribeToContacts(user.uid, (map) => { setContacts(map); setReady(true) })
  }, [user])

  // Make sure my exact username is findable (also back-fills existing accounts)
  useEffect(() => {
    if (user && userProfile?.username) registerUsername(user.uid, userProfile.username).catch(() => {})
  }, [user, userProfile?.username])

  // Findable by email unless the person switched it off (also back-fills existing accounts)
  useEffect(() => {
    if (user?.email && userProfile && userProfile.findByEmail !== false) registerEmailIndex(user.uid, user.email).catch(() => {})
  }, [user, userProfile])

  const contactIds = useMemo(() => new Set(Object.keys(contacts)), [contacts])
  const isContact = useCallback((uid) => !!contacts[uid], [contacts])
  const nameOf = useCallback((u) => {
    if (!u) return 'User'
    return contacts[u.uid]?.customName || u.username || 'User'
  }, [contacts])

  const value = useMemo(() => ({ contacts, contactIds, ready, isContact, nameOf }), [contacts, contactIds, ready, isContact, nameOf])
  return <ContactsContext.Provider value={value}>{children}</ContactsContext.Provider>
}

export const useContacts = () => useContext(ContactsContext)
