import { initializeApp } from 'firebase/app'
import { getAuth, browserLocalPersistence, browserSessionPersistence, setPersistence } from 'firebase/auth'
import { getFirestore } from 'firebase/firestore'
import { getAnalytics, isSupported } from 'firebase/analytics'

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
}

if (!firebaseConfig.apiKey || !firebaseConfig.projectId || !firebaseConfig.appId) {
  throw new Error('Missing Firebase settings in this build (VITE_FIREBASE_API_KEY / PROJECT_ID / APP_ID are empty). Check the GitHub secrets.')
}

const app = initializeApp(firebaseConfig)
export const auth = getAuth(app)
export const setAuthPersistence = async (rememberMe = true) => {
  await setPersistence(auth, rememberMe ? browserLocalPersistence : browserSessionPersistence)
}
export const db = getFirestore(app)
export let analytics = null
isSupported().then(s => { if (s) analytics = getAnalytics(app) })
export default app
