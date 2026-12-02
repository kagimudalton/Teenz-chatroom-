import { EmailAuthProvider, GoogleAuthProvider, reauthenticateWithCredential, reauthenticateWithPopup, signOut } from 'firebase/auth'
import { auth } from './firebase.js'
import { isNativeApp, getNativePlugin } from '../utils/platform.js'
import { removeSavedAccount } from './accountsService.js'

const API_BASE = import.meta.env.VITE_PUSH_API_BASE || (isNativeApp() ? 'https://teenz-chatroom.vercel.app' : '')

export const usesPassword = () => auth.currentUser?.providerData?.some((p) => p.providerId === 'password')

/** Confirms it is really you (password, or Google again) and then deletes everything. */
export const deleteMyAccount = async (password) => {
  const user = auth.currentUser
  if (!user) throw new Error('You are not signed in')
  if (usesPassword()) {
    if (!password) throw new Error('Enter your password to confirm')
    try { await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password)) }
    catch { throw new Error('That password is not correct') }
  } else if (isNativeApp()) {
    const plugin = getNativePlugin('FirebaseAuthentication')
    const res = await plugin.signInWithGoogle({ skipNativeAuth: true })
    await reauthenticateWithCredential(user, GoogleAuthProvider.credential(res?.credential?.idToken))
  } else {
    await reauthenticateWithPopup(user, new GoogleAuthProvider())
  }
  const token = await user.getIdToken(true)
  const uid = user.uid
  const res = await fetch(`${API_BASE}/api/delete-account`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: '{}' })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || `Server error ${res.status}`)
  try { removeSavedAccount(uid) } catch { /* ignore */ }
  try { await signOut(auth) } catch { /* the login no longer exists */ }
  return data
}
