import { createUserWithEmailAndPassword, signInWithEmailAndPassword, signInWithPopup, signInWithCredential, signInWithCustomToken, signInWithRedirect, getRedirectResult, GoogleAuthProvider, signOut, updateProfile, sendPasswordResetEmail, onAuthStateChanged } from 'firebase/auth'
import { doc, setDoc, getDoc, serverTimestamp, updateDoc } from 'firebase/firestore'
import { auth, db, setAuthPersistence } from './firebase.js'
import { uploadAvatar } from './cloudinaryService.js'
import { logEvent } from './analyticsService.js'
import { isNativeApp, getNativePlugin } from '../utils/platform.js'
import { apiBase } from '../utils/apiBase.js'

const googleProvider = new GoogleAuthProvider()
googleProvider.setCustomParameters({ prompt: 'select_account' })

const createUserDocument = async (uid, data) => {
  const userRef = doc(db, 'users', uid)
  const existing = await getDoc(userRef)
  if (!existing.exists()) {
    await setDoc(userRef, { uid, email: data.email || '', username: data.username || data.displayName || '', photoURL: data.photoURL || '', ageVerified: data.ageVerified || false, bio: '', isOnline: true, lastSeen: serverTimestamp(), createdAt: serverTimestamp() })
  } else {
    await updateDoc(userRef, { isOnline: true, lastSeen: serverTimestamp() })
  }
}

export const signUpWithEmail = async ({ email, password, username, ageVerified, rememberMe = true, photoFile = null }) => {
  if (!ageVerified) throw new Error('You must confirm you are 13 or older.')
  await setAuthPersistence(rememberMe)
  const { user } = await createUserWithEmailAndPassword(auth, email, password)
  let photoURL = ''
  if (photoFile) { try { photoURL = await uploadAvatar(photoFile) } catch (err) { console.warn('Avatar upload failed:', err.message) } }
  await updateProfile(user, { displayName: username, photoURL })
  await createUserDocument(user.uid, { email: user.email, username, photoURL, ageVerified })
  logEvent('sign_up', { method: 'email' })
  return user
}

export const signInWithEmail = async ({ email, password, rememberMe = true }) => {
  await setAuthPersistence(rememberMe)
  const { user } = await signInWithEmailAndPassword(auth, email, password)
  await createUserDocument(user.uid, { email: user.email })
  logEvent('login', { method: 'email' })
  return user
}

// Windows app: Google will not sign people in inside an app window, so the normal browser does it
// and hands this app a one-time token (see api/desktop-auth.js).
const signInWithGoogleDesktop = async (ageVerified) => {
  const bytes = crypto.getRandomValues(new Uint8Array(24))
  const code = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  const base = apiBase() || 'https://teenz-chatroom.vercel.app'
  const url = `${base}/?desktop_login=${code}`
  const open = () => (window.teenzDesktop.openExternal ? window.teenzDesktop.openExternal(url) : window.open(url, '_blank'))
  let cancelled = false
  const onCancel = () => { cancelled = true }
  const onReopen = () => open()
  window.addEventListener('amiko:desktop-cancel', onCancel)
  window.addEventListener('amiko:desktop-reopen', onReopen)
  const phase = (p) => window.dispatchEvent(new CustomEvent('amiko:desktop-login', { detail: { phase: p } }))
  phase('waiting')
  try {
    await open()
    const until = Date.now() + 3 * 60 * 1000
    while (Date.now() < until && !cancelled) {
      await new Promise((r) => setTimeout(r, 1000))
      if (cancelled) break
      let data = null
      try { data = await (await fetch(`${base}/api/desktop-auth?code=${code}`)).json() } catch { /* offline for a moment: keep trying */ }
      if (data?.token) {
        const { user } = await signInWithCustomToken(auth, data.token)
        await createUserDocument(user.uid, { email: user.email, displayName: user.displayName, photoURL: user.photoURL, ageVerified })
        logEvent('login', { method: 'google_desktop' })
        try { window.teenzDesktop.focus?.() } catch { /* ignore */ }
        return user
      }
    }
    if (cancelled) return null
    throw new Error('Sign-in timed out. Click "Continue with Google" again and finish signing in within 3 minutes.')
  } finally {
    window.removeEventListener('amiko:desktop-cancel', onCancel)
    window.removeEventListener('amiko:desktop-reopen', onReopen)
    phase('end')
  }
}

export const signInWithGoogle = async ({ ageVerified, rememberMe = true }) => {
  if (!ageVerified) throw new Error('You must confirm you are 13 or older.')
  await setAuthPersistence(rememberMe)
  if (typeof window !== 'undefined' && window.teenzDesktop) return signInWithGoogleDesktop(ageVerified)
  if (isNativeApp()) {
    const plugin = getNativePlugin('FirebaseAuthentication')
    if (!plugin) throw new Error('Google sign-in is not set up in this build of the app.')
    let res
    try {
      res = await plugin.signInWithGoogle({ skipNativeAuth: true })
    } catch (err) {
      if (/cancel/i.test(err?.message || '')) return null
      throw new Error('Google sign-in failed: ' + (err?.message || err?.code || JSON.stringify(err) || 'unknown error'))
    }
    const idToken = res?.credential?.idToken
    if (!idToken) throw new Error('Google did not return a sign-in token.')
    const { user } = await signInWithCredential(auth, GoogleAuthProvider.credential(idToken))
    await createUserDocument(user.uid, { email: user.email, displayName: user.displayName, photoURL: user.photoURL, ageVerified })
    logEvent('login', { method: 'google_native' })
    return user
  }
  try {
    const { user } = await signInWithPopup(auth, googleProvider)
    await createUserDocument(user.uid, { email: user.email, displayName: user.displayName, photoURL: user.photoURL, ageVerified })
    logEvent('login', { method: 'google' })
    return user
  } catch (err) {
    if (err.code === 'auth/popup-blocked') {
      sessionStorage.setItem('teenz_pending_google_age_verified', ageVerified ? 'true' : 'false')
      await signInWithRedirect(auth, googleProvider)
      return null
    }
    throw err
  }
}

export const checkGoogleRedirectResult = async () => {
  try {
    const result = await getRedirectResult(auth)
    if (result?.user) {
      const ageVerified = sessionStorage.getItem('teenz_pending_google_age_verified') === 'true'
      sessionStorage.removeItem('teenz_pending_google_age_verified')
      await createUserDocument(result.user.uid, { email: result.user.email, displayName: result.user.displayName, photoURL: result.user.photoURL, ageVerified })
      logEvent('login', { method: 'google_redirect' })
    }
  } catch (err) {
    console.warn('Redirect sign-in check failed:', err.message)
  }
}

export const signOutUser = async () => {
  const uid = auth.currentUser?.uid
  if (uid) await updateDoc(doc(db, 'users', uid), { isOnline: false, lastSeen: serverTimestamp() })
  try { const m = await import('./nativeNotify.js'); await m.stopNativeNotify() } catch { /* ignore */ }
  await signOut(auth)
}

export const getFriendlyAuthError = (err) => {
  const code = err?.code || ''
  const map = {
    'auth/wrong-password': 'That password doesn\'t match. Try again or reset it.',
    'auth/user-not-found': 'No account found with that email.',
    'auth/invalid-credential': 'Incorrect email or password.',
    'auth/invalid-email': 'That doesn\'t look like a valid email address.',
    'auth/email-already-in-use': 'An account already exists with that email.',
    'auth/weak-password': 'Please use a stronger password (at least 6 characters).',
    'auth/too-many-requests': 'Too many attempts. Please wait a moment and try again.',
    'auth/network-request-failed': 'Network error — check your connection and try again.',
    'auth/popup-closed-by-user': 'Sign-in was cancelled.',
    'auth/user-disabled': 'This account has been disabled.',
  }
  return map[code] || err?.message || 'Something went wrong. Please try again.'
}

export const resetPassword = async (email) => sendPasswordResetEmail(auth, email)
export const subscribeToAuthChanges = (callback) => onAuthStateChanged(auth, callback)
export const getUserDocument = async (uid) => {
  const snap = await getDoc(doc(db, 'users', uid))
  return snap.exists() ? snap.data() : null
}
