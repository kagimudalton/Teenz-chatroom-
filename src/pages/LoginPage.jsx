import { useState } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { signInWithEmail, signInWithGoogle, resetPassword, getFriendlyAuthError } from '../services/authService.js'
import toast from 'react-hot-toast'

const LoginPage = () => {
  const navigate = useNavigate()
  const location = useLocation()
  const from = location.state?.from?.pathname || '/chat'
  const [form, setForm] = useState({ email: location.state?.prefillEmail || '', password: '' })
  const [ageVerified, setAgeVerified] = useState(false)
  const [rememberMe, setRememberMe] = useState(true)
  const [loading, setLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [showResetModal, setShowResetModal] = useState(false)
  const [resetEmail, setResetEmail] = useState('')
  const [resetSending, setResetSending] = useState(false)
  const [resetSent, setResetSent] = useState(false)

  const handleChange = (e) => setForm((p) => ({ ...p, [e.target.name]: e.target.value }))

  const handleEmailLogin = async (e) => {
    e.preventDefault()
    setLoading(true)
    try {
      await signInWithEmail({ email: form.email, password: form.password, rememberMe })
      navigate(from, { replace: true })
    } catch (err) {
      toast.error(getFriendlyAuthError(err))
    } finally {
      setLoading(false)
    }
  }

  const handleSendReset = async (e) => {
    e.preventDefault()
    if (!resetEmail.trim()) return
    setResetSending(true)
    try {
      await resetPassword(resetEmail.trim())
      setResetSent(true)
      toast.success('Password reset email sent!')
    } catch (err) {
      console.error('reset failed:', err)
      toast.error(err?.code ? `${getFriendlyAuthError(err)} (${err.code})` : getFriendlyAuthError(err), { id: 'reset-error' })
    } finally {
      setResetSending(false)
    }
  }

  const handleGoogleLogin = async () => {
    if (!ageVerified) { toast.error('Please confirm you are 13 or older.'); return }
    setLoading(true)
    try {
      await signInWithGoogle({ ageVerified, rememberMe })
      navigate(from, { replace: true })
    } catch (err) {
      toast.error(getFriendlyAuthError(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-header">
          <img src="/logo.png" alt="" width="84" height="84" style={{ display: 'block', margin: '0 auto 8px', filter: 'drop-shadow(0 8px 22px rgba(110,70,255,.45))' }} />
          <div className="auth-logo">Amiko</div>
          <p className="auth-subtitle">Welcome back 👋</p>
        </div>
        <button className="google-btn" onClick={handleGoogleLogin} disabled={loading}>
          Continue with Google
        </button>
        <div className="auth-divider"><span>or sign in with email</span></div>
        <form className="auth-form" onSubmit={handleEmailLogin}>
          <div className="form-group">
            <label>Email</label>
            <input name="email" type="email" value={form.email} onChange={handleChange} placeholder="you@example.com" required />
          </div>
          <div className="form-group">
            <label>Password</label>
            <div className="password-field">
              <input name="password" type={showPassword ? 'text' : 'password'} value={form.password} onChange={handleChange} placeholder="••••••••" required />
              <button type="button" className="password-toggle" onClick={() => setShowPassword(v => !v)}>{showPassword ? '🙈' : '👁️'}</button>
            </div>
            <button type="button" className="forgot-password-link" onClick={() => { setShowResetModal(true); setResetEmail(form.email); setResetSent(false) }}>
              Forgot password?
            </button>
          </div>
          <div className="form-checkboxes">
            <label className="checkbox-label">
              <input type="checkbox" checked={ageVerified} onChange={e => setAgeVerified(e.target.checked)} />
              <span className="checkmark" />I confirm I am 13 or older
            </label>
            <label className="checkbox-label">
              <input type="checkbox" checked={rememberMe} onChange={e => setRememberMe(e.target.checked)} />
              <span className="checkmark" />Stay logged in
            </label>
          </div>
          <button type="submit" className="auth-submit-btn" disabled={loading}>
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>
        <p className="auth-switch">No account? <Link to="/signup">Create one free</Link></p>
        <p style={{ textAlign: 'center', fontSize: 11, opacity: 0.45, marginTop: 8 }}>Build {import.meta.env.VITE_BUILD_ID || 'web'}</p>
      </div>

      {showResetModal && (
        <div className="lock-screen" onClick={() => setShowResetModal(false)}>
          <div className="lock-screen-card" onClick={e => e.stopPropagation()}>
            {resetSent ? (
              <>
                <div className="lock-screen-icon">📩</div>
                <h2>Check your email</h2>
                <p>We sent a password reset link to <b>{resetEmail}</b>. It can take a few minutes — <b>check your Spam / Promotions folder</b>. If you signed up with Google, there is no password: use “Continue with Google” instead.</p>
                <p style={{ fontSize: '.85rem', opacity: .8 }}>🔒 Your private chats are end-to-end encrypted. A new password gets you back into your account, and your old messages come back with your <b>backup passphrase</b> (the app asks for it after you sign in on a new phone). Without it, older private messages cannot be read, not even by us.</p>
                <button className="lock-unlock-btn" onClick={() => setShowResetModal(false)}>Done</button>
              </>
            ) : (
              <>
                <div className="lock-screen-icon">🔑</div>
                <h2>Reset your password</h2>
                <p>Enter the email on your account and we'll send you a reset link.</p>
                <form onSubmit={handleSendReset}>
                  <input
                    type="email"
                    className="lock-pin-input"
                    style={{ letterSpacing: 'normal', fontSize: '1rem', textAlign: 'left' }}
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="you@example.com"
                    autoFocus
                  />
                  <button type="submit" className="lock-unlock-btn" disabled={!resetEmail.trim() || resetSending}>
                    {resetSending ? 'Sending…' : 'Send reset link'}
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default LoginPage
