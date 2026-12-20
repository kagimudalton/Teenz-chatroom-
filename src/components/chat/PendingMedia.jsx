import { cancelOutboxItem } from '../../services/outbox.js'

const PendingMedia = ({ it }) => {
  const label = it.err && it.state !== 'sending' && navigator.onLine !== false ? `Could not send: ${it.err}` : it.state === 'sending' ? `Sending… ${it.pct || 0}%` : (navigator.onLine === false ? 'Waiting for network…' : 'Waiting to send…')
  return (
    <div className="msg-bubble-wrap mine pending-media">
      <div className={`msg-bubble mine ${it.type}`}>
        {it.type === 'image' && (it.preview ? <img src={it.preview} alt="" className="msg-image" /> : <div className="msg-media-loading" style={{ padding: '28px 18px' }}>🖼️ Photo</div>)}
        {it.type === 'video' && (it.preview ? <video src={it.preview} className="msg-video" muted playsInline preload="metadata" /> : <div className="msg-media-loading" style={{ padding: '28px 18px' }}>🎬 Video</div>)}
        {it.type === 'audio' && <div className="msg-media-loading" style={{ padding: '14px 18px' }}>🎙️ Voice message</div>}
        <div className="pending-tag"><span>{it.state === 'sending' ? '⬆️' : '🕓'}</span> {label}
          {it.state !== 'sending' && <button type="button" onClick={() => cancelOutboxItem(it.id)}>Cancel</button>}</div>
      </div>
    </div>
  )
}

export default PendingMedia
