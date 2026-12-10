import { useEffect, useRef } from 'react'
import UserAvatar from '../ui/UserAvatar.jsx'
import { MicIcon, MicOffIcon, VideoIcon, VideoOffIcon, ScreenShareIcon, PhoneHangupIcon } from './CallIcons.jsx'
import { useContacts } from '../../features/contacts/ContactsContext.jsx'

const CallModal = ({ callHook, otherUser, onClose }) => {
  const { nameOf } = useContacts()
  const {
    callState, callType,
    isMuted, isCameraOff, isScreenSharing,
    localVideoRef, remoteVideoRef, remoteStreamRef,
    callDuration, formatDuration, error, diag, remoteRinging, captions,
    toggleMute, toggleCamera, toggleScreenShare, hangUp,
  } = callHook

  useEffect(() => {
    if (callState === 'ended') {
      setTimeout(onClose, 2000)
    }
  }, [callState])

  // Re-attach the remote stream whenever the DOM structure changes (e.g. the
  // video element only exists once callState becomes 'active'). Effects run
  // after React commits the DOM, so this guarantees the element actually
  // exists by the time we try to attach — fixes the race where the stream
  // arrived and tried to attach in the same tick the element was created.
  useEffect(() => {
    const el = remoteVideoRef.current
    const stream = remoteStreamRef?.current
    if (el && stream) {
      el.srcObject = stream
      el.muted = false
      el.volume = 1.0
      el.play?.().catch(console.warn)
    }
  }, [callState, callType])

  const stateLabel = {
    calling: remoteRinging ? 'Ringing…' : 'Calling…',
    connecting: 'Connecting…',
    incoming: 'Connecting…',
    active: formatDuration ? formatDuration(callDuration) : '00:00',
    ended: 'Call ended',
  }[callState] || ''

  return (
    <div className="call-modal">
      <div className="call-remote">
        {callType === 'video' && callState === 'active' ? (
          <video
            ref={remoteVideoRef}
            className="remote-video"
            autoPlay
            playsInline
            muted={false}
            style={{ width: '100%', height: '100%', objectFit: 'cover', background: '#000' }}
          />
        ) : (
          <div className="call-avatar-bg">
            <div className="call-avatar-ring">
              <UserAvatar user={otherUser} size={110} />
            </div>
            <div className="call-name">{nameOf(otherUser)}</div>
            <div className={`call-state-label ${callState === 'calling' || callState === 'connecting' ? 'pulse' : ''}`}>
              {stateLabel}
            </div>
            {/* Hidden audio element for voice calls */}
            {callType === 'audio' && (
              <audio
                ref={remoteVideoRef}
                autoPlay
                playsInline
                muted={false}
                style={{ display: 'none' }}
              />
            )}
          </div>
        )}
      </div>

      {callType === 'video' && (
        <div className={`call-local ${isCameraOff ? 'cam-off' : ''}`}>
          <video
            ref={localVideoRef}
            className="local-video"
            autoPlay
            playsInline
            muted
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
          {isCameraOff && (
            <div className="cam-off-overlay">
              <span>📷</span>
              <p>Camera off</p>
            </div>
          )}
        </div>
      )}

      {error && <div className="call-error">{error}</div>}
      {diag && error && <div className="call-diag">{diag}</div>}

      {captions?.on && captions.lines.length > 0 && (
        <div className="call-captions" aria-live="polite">
          {captions.lines.map((l) => (
            <div key={l.id} className={`call-caption ${l.from}`}>
              <span>{l.tr || l.text}</span>
              {l.tr && <small>{l.text}</small>}
            </div>
          ))}
        </div>
      )}

      <div className="call-controls">
        <div className="call-controls-row">
          <div className="call-ctrl-group">
            <button className={`call-ctrl-btn ${isMuted ? 'active-ctrl' : ''}`} onClick={toggleMute}>
              {isMuted ? <MicOffIcon /> : <MicIcon />}
            </button>
            <span className="call-ctrl-label">{isMuted ? 'Unmute' : 'Mute'}</span>
          </div>
          {callType === 'video' && (
            <div className="call-ctrl-group">
              <button className={`call-ctrl-btn ${isCameraOff ? 'active-ctrl' : ''}`} onClick={toggleCamera}>
                {isCameraOff ? <VideoOffIcon /> : <VideoIcon />}
              </button>
              <span className="call-ctrl-label">{isCameraOff ? 'Show cam' : 'Hide cam'}</span>
            </div>
          )}
          {callType === 'video' && callState === 'active' && (
            <div className="call-ctrl-group">
              <button className={`call-ctrl-btn screen-share-btn ${isScreenSharing ? 'active-ctrl' : ''}`} onClick={toggleScreenShare}>
                <ScreenShareIcon />
              </button>
              <span className="call-ctrl-label">{isScreenSharing ? 'Stop share' : 'Share screen'}</span>
            </div>
          )}
          {callState === 'active' && captions && (
            <div className="call-ctrl-group">
              <button className={`call-ctrl-btn ${captions.on ? 'active-ctrl' : ''}`} onClick={captions.toggle} style={{ fontWeight: 800, fontSize: '.8rem' }}>CC</button>
              <span className="call-ctrl-label">{captions.on ? 'Captions on' : 'Captions'}</span>
            </div>
          )}
          <div className="call-ctrl-group">
            <button className="call-ctrl-btn hang-up" onClick={() => { hangUp(); onClose() }}>
              <PhoneHangupIcon />
            </button>
            <span className="call-ctrl-label">End</span>
          </div>
        </div>
      </div>
    </div>
  )
}

export default CallModal
