import { useEffect, useState } from 'react'

const SplashScreen = () => {
  const [animate, setAnimate] = useState(false)

  useEffect(() => {
    setTimeout(() => setAnimate(true), 100)
  }, [])

  return (
    <div className={`splash-screen ${animate ? 'animate' : ''}`}>
      <div className="splash-bg" />
      <div className="splash-overlay" />
      <div className="splash-content">
        <div style={{ marginBottom: 14 }}><img src="/logo.png" alt="Amiko" width="112" height="112" style={{ display: 'block', margin: '0 auto', filter: 'drop-shadow(0 10px 28px rgba(110,70,255,.55))' }} /></div>
        <div className="splash-logo">
          <span className="splash-word-teenz">Amiko</span>
        </div>
        <div className="splash-tagline">Chat. Connect. Vibe. 🔥</div>
        <div className="splash-loader">
          <div className="splash-dot" />
          <div className="splash-dot" />
          <div className="splash-dot" />
        </div>
      </div>
    </div>
  )
}

export default SplashScreen
