import { useState } from 'react'
import { BLOBS, WORDS } from './stickerArt.jsx'

// Animated sticker packs (pure emoji + CSS motion, no external files).
// Each sticker has a permanent id used when sending, and a looping animation class.
const ANIMS = ['beat', 'bounce', 'flicker', 'pulse', 'spin', 'shake', 'twinkle', 'swing', 'float', 'jelly', 'wiggle', 'zoom']

// The original eight keep their ids and animations so old messages look the same.
const CLASSIC = [
  { id: 'heart-beat', emoji: '❤️', animClass: 'sticker-anim-beat' },
  { id: 'thumbs-bounce', emoji: '👍', animClass: 'sticker-anim-bounce' },
  { id: 'fire-flicker', emoji: '🔥', animClass: 'sticker-anim-flicker' },
  { id: 'clap-pulse', emoji: '👏', animClass: 'sticker-anim-pulse' },
  { id: 'party-spin', emoji: '🎉', animClass: 'sticker-anim-spin' },
  { id: 'laugh-shake', emoji: '😂', animClass: 'sticker-anim-shake' },
  { id: 'star-twinkle', emoji: '⭐', animClass: 'sticker-anim-twinkle' },
  { id: 'wave-swing', emoji: '👋', animClass: 'sticker-anim-swing' },
]

const make = (key, list) => list.split(' ').map((emoji, i) => ({ id: `${key}-${i}`, emoji, animClass: `sticker-anim-${ANIMS[(i * 5 + key.length) % ANIMS.length]}` }))

const withMotion = (list, anims) => list.map((s, i) => ({ ...s, animClass: `sticker-anim-${anims[i % anims.length]}` }))

export const PACKS = [
  { key: 'blobs', icon: 'art', name: 'Blobs', stickers: withMotion(BLOBS, ['bounce', 'jelly', 'float', 'wiggle']) },
  { key: 'words', icon: 'art', name: 'Words', stickers: withMotion(WORDS, ['pulse', 'wiggle', 'jelly']) },
  { key: 'classic', icon: '⭐', name: 'Classic', stickers: CLASSIC },
  { key: 'feel', icon: '😍', name: 'Feelings', stickers: make('feel', '😍 🥹 😭 😡 😱 🤯 🥳 🤩 😴 🤗 🙄 😎') },
  { key: 'love', icon: '💕', name: 'Love', stickers: make('love', '💕 💖 💘 😘 🌹 💌 💍 🫶 💋 🥰 💞 🌷') },
  { key: 'party', icon: '🎂', name: 'Party', stickers: make('party', '🎂 🎁 🎈 🥂 🍾 🪩 🎊 🏆 🎶 🎤 🪅 🎇') },
  { key: 'fun', icon: '🔥', name: 'Vibes', stickers: make('fun', '💯 ✨ 💥 ⚡ 🚀 👀 💀 🤌 🫡 🙌 💪 🫠') },
  { key: 'pets', icon: '🐶', name: 'Animals', stickers: make('pets', '🐶 🐱 🐼 🦄 🐸 🐵 🦁 🐧 🐢 🦋 🐙 🐥') },
  { key: 'food', icon: '🍕', name: 'Food', stickers: make('food', '🍕 🍔 🍟 🌮 🍦 🍩 🍿 ☕ 🍉 🍫 🥭 🍜') },
]

export const STICKERS = PACKS.flatMap((p) => p.stickers)

export const getStickerById = (id) => STICKERS.find((s) => s.id === id) || STICKERS[0]

/** Shows one sticker: drawn artwork for the new packs, emoji for the older ones. Size follows the font size. */
export const StickerView = ({ id }) => {
  const s = getStickerById(id)
  return <span className={`sticker-display ${s.animClass}`}>{s.art ? s.art() : s.emoji}</span>
}

const RECENT_KEY = 'teenz_recent_stickers'
const readRecent = () => { try { return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]') } catch { return [] } }
const pushRecent = (id) => { try { localStorage.setItem(RECENT_KEY, JSON.stringify([id, ...readRecent().filter((x) => x !== id)].slice(0, 12))) } catch { /* ignore */ } }

const StickerPicker = ({ onSelect, onClose }) => {
  const [tab, setTab] = useState(() => (readRecent().length ? 'recent' : 'blobs'))
  const recent = readRecent().map((id) => STICKERS.find((s) => s.id === id)).filter(Boolean)
  const list = tab === 'recent' ? recent : (PACKS.find((p) => p.key === tab)?.stickers || [])

  const pick = (id) => { pushRecent(id); onSelect(id) }

  return (
    <div className="sticker-picker" onClick={(e) => e.stopPropagation()}>
      <div className="sticker-picker-header">
        <span>Stickers</span>
        <button className="emoji-close" onClick={onClose}>✕</button>
      </div>
      <div className="sticker-tabs">
        {recent.length > 0 && <button className={tab === 'recent' ? 'active' : ''} onClick={() => setTab('recent')} title="Recent">🕘</button>}
        {PACKS.map((p) => (
          <button key={p.key} className={tab === p.key ? 'active' : ''} onClick={() => setTab(p.key)} title={p.name}>{p.icon === 'art' ? <span className="sticker-tab-art">{p.stickers[0].art()}</span> : p.icon}</button>
        ))}
      </div>
      <div className="sticker-picker-grid">
        {list.map((sticker) => (
          <button key={sticker.id} className="sticker-picker-item" onClick={() => pick(sticker.id)}>
            <span className={`sticker-display ${sticker.animClass}`}>{sticker.art ? sticker.art() : sticker.emoji}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

export default StickerPicker
