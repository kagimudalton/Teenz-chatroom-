import { useState } from 'react'
import { LANGS, getTargetLang, setTargetLang } from '../../services/translateService.js'

const TranslateLang = () => {
  const [lang, setLang] = useState(getTargetLang())
  return (
    <div style={{ margin: '12px 0' }}>
      <h4>🌐 Translate messages to</h4>
      <select value={lang} onChange={(e) => { setLang(e.target.value); setTargetLang(e.target.value) }}
        style={{ width: '100%', padding: 12, borderRadius: 12, background: 'rgba(255,255,255,.07)', border: '1px solid var(--border)', color: 'inherit' }}>
        {LANGS.map(([c, n]) => <option key={c} value={c} style={{ color: '#000' }}>{n}</option>)}
      </select>
      <small style={{ color: 'var(--text-muted)' }}>Long-press a message, then tap Translate.</small>
    </div>
  )
}

export default TranslateLang
