import { BLOBS } from '../chat/stickerArt.jsx'

// The Teenz mascot: the same blob that lives in the stickers, used for empty screens and the start-up screen.
const MOODS = { happy: 'blob-happy', love: 'blob-love', think: 'blob-think', cool: 'blob-cool', sleepy: 'blob-sleepy', shy: 'blob-shy', party: 'blob-party', shock: 'blob-shock', cry: 'blob-cry', silly: 'blob-silly' }

const Mascot = ({ mood = 'happy', size = '5rem', still = false }) => {
  const art = (BLOBS.find((b) => b.id === MOODS[mood]) || BLOBS[0]).art
  return <span className={`mascot ${still ? '' : 'mascot-float'}`} style={{ fontSize: size }}>{art()}</span>
}

export default Mascot
