import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

// Premium profile-photo viewer: blurred backdrop, big rounded photo, name below, double-tap zoom, swipe-down / tap to close.
const ProfilePhotoViewer = ({ url, name, subtitle, onClose }) => {
  const [zoomed, setZoomed] = useState(false)
  const [closing, setClosing] = useState(false)
  const lastTap = useRef(0)
  const startY = useRef(null)
  const [dragY, setDragY] = useState(0)

  const close = () => { setClosing(true); setTimeout(onClose, 160) }

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') close() }
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = '' }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const onTap = (e) => {
    e.stopPropagation()
    const now = Date.now()
    if (now - lastTap.current < 300) setZoomed((z) => !z)
    lastTap.current = now
  }

  const onTouchStart = (e) => { startY.current = e.touches[0].clientY }
  const onTouchMove = (e) => { if (startY.current != null && !zoomed) setDragY(Math.max(0, e.touches[0].clientY - startY.current)) }
  const onTouchEnd = () => { if (dragY > 110) close(); else setDragY(0); startY.current = null }

  return createPortal(
    <div className={`ppv ${closing ? 'closing' : ''}`} onClick={close}>
      <div className="ppv-bg" style={{ backgroundImage: `url("${url}")` }} />
      <div className="ppv-top" onClick={(e) => e.stopPropagation()}>
        <button className="ppv-close" onClick={close} aria-label="Close">✕</button>
        <div className="ppv-title">
          <span className="ppv-name">{name || 'Profile photo'}</span>
          {subtitle && <span className="ppv-sub">{subtitle}</span>}
        </div>
      </div>
      <div
        className="ppv-stage"
        style={{ transform: `translateY(${dragY}px)`, opacity: 1 - Math.min(dragY / 400, 0.6) }}
        onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}
      >
        <img
          src={url}
          alt={name || 'Profile photo'}
          className={`ppv-img ${zoomed ? 'zoomed' : ''}`}
          onClick={onTap}
          referrerPolicy="no-referrer"
          draggable={false}
        />
      </div>
      <div className="ppv-hint">Double-tap to {zoomed ? 'zoom out' : 'zoom in'} · swipe down to close</div>
    </div>,
    document.body
  )
}

export default ProfilePhotoViewer
