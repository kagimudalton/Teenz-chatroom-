import { useState, useEffect } from 'react'
import { doc, onSnapshot } from 'firebase/firestore'
import { db } from '../services/firebase.js'
import { useAuth } from '../features/auth/AuthContext.jsx'

const DEFAULT_WALLPAPER = { id: 'default', name: 'Default', type: 'gradient', value: 'linear-gradient(135deg, #0F0C29, #302B63, #24243E)' }

// Wallpaper for ONE chat: this chat's own wallpaper if set, otherwise the "all chats" wallpaper, otherwise default.
export const useWallpaper = (chatId) => {
  const { user } = useAuth()
  const [data, setData] = useState({ global: null, perChat: {} })

  useEffect(() => {
    if (!user) return
    const unsubscribe = onSnapshot(doc(db, 'users', user.uid), (snap) => {
      const d = snap.exists() ? snap.data() : {}
      setData({ global: d.wallpaper || null, perChat: d.chatWallpapers || {} })
    })
    return () => unsubscribe()
  }, [user])

  const wallpaper = (chatId && data.perChat[chatId]) || data.global || DEFAULT_WALLPAPER
  const hasOwnWallpaper = !!(chatId && data.perChat[chatId])
  const updateWallpaper = () => {} // Firestore snapshot updates this instantly

  return { wallpaper, hasOwnWallpaper, updateWallpaper }
}
