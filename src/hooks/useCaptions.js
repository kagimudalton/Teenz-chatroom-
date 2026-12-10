import { useState, useEffect, useRef, useCallback } from 'react'
import { translateText, getTargetLang } from '../services/translateService.js'

// Live captions for calls. Each phone listens to its OWN voice (browser speech recognition) and sends the text to the other
// side over the call connection (never through a server). The listener's phone translates it into their language.
// Where a phone cannot listen (some phone apps), it can still read the other person's captions.
const SR = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null

export const useCaptions = (pcRef, callActive) => {
  const [on, setOn] = useState(false)
  const [lines, setLines] = useState([]) // { id, from: 'me'|'them', text, tr }
  const recRef = useRef(null)
  const stopRef = useRef(false)
  const idRef = useRef(0)

  const push = useCallback((line) => {
    const id = ++idRef.current
    setLines((l) => [...l.slice(-2), { ...line, id }])
    setTimeout(() => setLines((l) => l.filter((x) => x.id !== id)), 9000)
    return id
  }, [])

  // receive the other person's captions (also works when this phone can't listen itself)
  useEffect(() => {
    const ch = pcRef.current?._captions
    if (!callActive || !on || !ch) return
    const onMsg = async (e) => {
      let t = ''
      try { t = String(JSON.parse(e.data).t || '').slice(0, 400) } catch { return }
      if (!t) return
      const id = push({ from: 'them', text: t, tr: '' })
      try {
        const tr = await translateText(t, getTargetLang())
        if (tr && tr.trim().toLowerCase() !== t.trim().toLowerCase()) setLines((l) => l.map((x) => (x.id === id ? { ...x, tr } : x)))
      } catch { /* keep the original text */ }
    }
    ch.addEventListener('message', onMsg)
    return () => ch.removeEventListener('message', onMsg)
  }, [callActive, on, pcRef, push])

  // listen to my own voice and send it
  useEffect(() => {
    if (!callActive || !on || !SR) return
    stopRef.current = false
    const rec = new SR()
    rec.continuous = true
    rec.interimResults = false
    rec.lang = navigator.language || 'en-US'
    rec.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (!e.results[i].isFinal) continue
        const t = e.results[i][0].transcript.trim()
        if (!t) continue
        push({ from: 'me', text: t, tr: '' })
        const ch = pcRef.current?._captions
        try { if (ch?.readyState === 'open') ch.send(JSON.stringify({ t })) } catch { /* ignore */ }
      }
    }
    rec.onend = () => { if (!stopRef.current) { try { rec.start() } catch { /* ignore */ } } }
    rec.onerror = (e) => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') stopRef.current = true }
    try { rec.start() } catch { /* ignore */ }
    recRef.current = rec
    return () => { stopRef.current = true; try { rec.stop() } catch { /* ignore */ } recRef.current = null }
  }, [callActive, on, pcRef, push])

  useEffect(() => { if (!callActive) { setOn(false); setLines([]) } }, [callActive])

  return { on, toggle: () => setOn((v) => !v), lines, canListen: !!SR }
}
