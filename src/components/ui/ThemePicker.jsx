import { useState } from 'react'
import { PRESET_THEMES, saveTheme, getMode, saveMode, getAnim, saveAnim } from '../../services/themeService.js'
import { useAuth } from '../../features/auth/AuthContext.jsx'
import toast from 'react-hot-toast'

const ThemePicker = ({ onClose }) => {
  const { user } = useAuth()
  const [selected, setSelected] = useState(null)
  const [saving, setSaving] = useState(false)
  const [mode, setMode] = useState(getMode())
  const [anim, setAnim] = useState(getAnim())

  const handleSelect = async (theme) => {
    setSelected(theme.id)
    setSaving(true)
    try {
      await saveTheme(user.uid, theme)
      toast.success(`${theme.name} theme applied! 🎨`)
    } catch (err) {
      toast.error('Failed to save theme')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Appearance</h2>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>
        <div className="mode-switch" role="tablist" aria-label="Dark or light">
          {[['system', 'Auto'], ['dark', 'Dark'], ['light', 'Light']].map(([id, label]) => (
            <button key={id} type="button" className={mode === id ? 'active' : ''} onClick={() => { setMode(id); saveMode(id) }}>{label}</button>
          ))}
        </div>
        <p style={{ padding: '10px 20px 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}>Animations</p>
        <div className="mode-switch" role="tablist" aria-label="Animations">
          {[['full', 'Full'], ['calm', 'Calm'], ['off', 'Off']].map(([id, label]) => (
            <button key={id} type="button" className={anim === id ? 'active' : ''} onClick={() => { setAnim(id); saveAnim(id) }}>{label}</button>
          ))}
        </div>
        <p style={{ padding: '4px 20px 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
          Accent colour is saved to your account.
        </p>
        <div className="theme-grid">
          {PRESET_THEMES.map((theme) => (
            <button
              key={theme.id}
              className={`theme-item ${selected === theme.id ? 'selected' : ''}`}
              onClick={() => handleSelect(theme)}
              disabled={saving}
            >
              <div
                className="theme-preview"
                style={{ background: theme.bg }}
              >
                <div className="theme-bubble" style={{ background: theme.primary }} />
                <div className="theme-bubble-sm" style={{ background: theme.secondary }} />
              </div>
              <span className="theme-name">{theme.name}</span>
              {selected === theme.id && <div className="wallpaper-check">✓</div>}
            </button>
          ))}
        </div>
        <div style={{ padding: '16px 20px' }}>
          <button className="auth-submit-btn" onClick={onClose}>Done</button>
        </div>
      </div>
    </div>
  )
}

export default ThemePicker
