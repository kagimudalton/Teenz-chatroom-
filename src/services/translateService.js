// Free translation (MyMemory). Detects the language automatically. No account or key needed.
export const LANGS = [
  ['en', 'English'], ['sw', 'Kiswahili'], ['lg', 'Luganda'], ['fr', 'Français'], ['es', 'Español'], ['pt', 'Português'],
  ['ar', 'العربية'], ['hi', 'हिन्दी'], ['zh', '中文'], ['de', 'Deutsch'], ['ru', 'Русский'], ['it', 'Italiano'], ['tr', 'Türkçe'],
]
const KEY = 'teenz_translate_lang'

export const getTargetLang = () => {
  try { const v = localStorage.getItem(KEY); if (v) return v } catch { /* ignore */ }
  const dev = (navigator.language || 'en').slice(0, 2).toLowerCase()
  return LANGS.some(([c]) => c === dev) ? dev : 'en'
}
export const setTargetLang = (code) => { try { localStorage.setItem(KEY, code) } catch { /* ignore */ } }

export const translateText = async (text, target = getTargetLang()) => {
  const q = text.slice(0, 480)
  const res = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(q)}&langpair=Autodetect|${target}`)
  if (!res.ok) throw new Error('Translation service is busy')
  const j = await res.json()
  const out = j?.responseData?.translatedText
  if (!out || /INVALID|MYMEMORY WARNING|QUERY LENGTH/i.test(out)) throw new Error('Could not translate this message')
  return out
}
