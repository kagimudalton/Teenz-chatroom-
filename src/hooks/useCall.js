import { notifyPush } from '../services/pushService.js'
import { useState, useEffect, useRef, useCallback } from 'react'
import { initiateCall, answerCall, rejectCall, endCall, getLocalStream, turnStatus, subscribeToIncomingCalls, markCallRinging } from '../services/callService.js'
import { startRingback, stopRingback } from '../services/ringtoneService.js'
import { doc, onSnapshot } from 'firebase/firestore'
import { db } from '../services/firebase.js'
import { logCallMessage } from '../services/chatService.js'
import { generateConversationId } from '../utils/helpers.js'
import { useAuth } from '../features/auth/AuthContext.jsx'
import toast from 'react-hot-toast'
import { useCaptions } from './useCaptions.js'
import { takeDeclinedCall } from '../services/nativeNotify.js'
import { startNativeShare } from '../utils/nativeScreenShare.js'

export const useCall = () => {
  const { user } = useAuth()
  const [callState, setCallState] = useState('idle')
  const [callType, setCallType] = useState('video')
  const [incomingCall, setIncomingCall] = useState(null)
  const [callPartner, setCallPartner] = useState(null)
  const [remoteRinging, setRemoteRinging] = useState(false)
  const [isMuted, setIsMuted] = useState(false)
  const [isCameraOff, setIsCameraOff] = useState(false)
  const [isScreenSharing, setIsScreenSharing] = useState(false)
  const [error, setError] = useState(null)
  const [callDuration, setCallDuration] = useState(0)

  const peerConnectionRef = useRef(null)
  const captions = useCaptions(peerConnectionRef, callState === 'active')
  const localStreamRef = useRef(null)
  const screenStreamRef = useRef(null)
  const nativeStopRef = useRef(null)
  const cameraTrackRef = useRef(null)
  const isCallerRef = useRef(false)
  const reachedActiveRef = useRef(false)
  const callStartTimeRef = useRef(null)
  const callDocUnsubRef = useRef(null)
  const currentReceiverIdRef = useRef(null)
  const loggedOutcomeRef = useRef(false)
  const remoteStreamRef = useRef(null)
  const callIdRef = useRef(null)
  const cleanupRef = useRef(null)
  const timerRef = useRef(null)
  const localVideoRef = useRef(null)
  const remoteVideoRef = useRef(null)

  useEffect(() => {
    if (!user) return
    const unsubscribe = subscribeToIncomingCalls(user.uid, async (call) => {
      // declined from the notification while the app was closed: tell the caller, never show the banner
      const declined = await takeDeclinedCall()
      if (declined) rejectCall(declined, 'declined').catch(() => {})
      if (declined && declined === call.callId) return
      if (callState === 'idle') {
        setIncomingCall(call)
        setCallState('incoming')
        setCallType(call.type)
        markCallRinging(call.callId) // lets the caller see "Ringing…"
      }
    })
    return () => unsubscribe()
  }, [user, callState])

  useEffect(() => {
    if (callState === 'active') {
      timerRef.current = setInterval(() => setCallDuration(d => d + 1), 1000)
    } else {
      clearInterval(timerRef.current)
      setCallDuration(0)
    }
    return () => clearInterval(timerRef.current)
  }, [callState])

  const attachStream = useCallback((ref, stream) => {
    if (ref.current && stream) {
      ref.current.srcObject = stream
      ref.current.muted = ref === localVideoRef
      ref.current.volume = ref === remoteVideoRef ? 1.0 : 0
      ref.current.play().catch(e => console.warn('play error:', e))
    }
  }, [])

  const hangUpRef = useRef(null)
  const [diag, setDiag] = useState('')

  // The call only counts as "connected" once media can really flow (ICE connected),
  // not just because the other side's answer arrived.
  const markActive = () => {
    if (reachedActiveRef.current) return
    reachedActiveRef.current = true
    callStartTimeRef.current = Date.now()
    setCallState('active')
  }

  const watchConnection = (pc) => {
    let dropTimer = null
    pc.addEventListener('iceconnectionstatechange', () => {
      if (['connected', 'completed'].includes(pc.iceConnectionState)) markActive()
    })
    pc.addEventListener('connectionstatechange', () => {
      const s = pc.connectionState
      if (s === 'connected') markActive()
      if (s === 'failed') {
        setError("Couldn't connect the call. Your networks may be blocking a direct connection.")
        hangUpRef.current?.()
      } else if (s === 'closed') {
        hangUpRef.current?.()
      } else if (s === 'disconnected') {
        // mobile networks flicker; only give up if it does not recover
        dropTimer = setTimeout(() => { if (pc.connectionState === 'disconnected') hangUpRef.current?.() }, 10000)
      } else if (dropTimer) { clearTimeout(dropTimer); dropTimer = null }
    })
  }

  const startCall = useCallback(async (partnerId, partnerUser, type = 'video') => {
    try {
      setError(null)
      setCallState('calling')
      setCallType(type)
      setCallPartner(partnerUser)
      isCallerRef.current = true
      reachedActiveRef.current = false
      callStartTimeRef.current = null
      currentReceiverIdRef.current = partnerId
      loggedOutcomeRef.current = false

      const stream = await getLocalStream(type === 'video', true)
      localStreamRef.current = stream

      // Ensure all tracks enabled
      stream.getTracks().forEach(t => { t.enabled = true })
      attachStream(localVideoRef, stream)

      const { callId, peerConnection, cleanup } = await initiateCall(user.uid, partnerId, type, stream)
      callIdRef.current = callId
      peerConnectionRef.current = peerConnection
      cleanupRef.current = cleanup

      peerConnection.ontrack = (event) => {
        console.log('Got remote track:', event.track.kind, 'streams:', event.streams.length)
        if (event.streams[0]) {
          remoteStreamRef.current = event.streams[0]
        } else {
          // Fallback: no stream grouping info from the browser — build/extend
          // our own persistent stream so a second track (e.g. video arriving
          // after audio) doesn't silently overwrite the first.
          if (!remoteStreamRef.current) remoteStreamRef.current = new MediaStream()
          remoteStreamRef.current.addTrack(event.track)
        }
        attachStream(remoteVideoRef, remoteStreamRef.current)
      }

      watchConnection(peerConnection)

      // Watch the call doc for the ENTIRE call lifecycle — covers the other
      // side declining, not answering in time, or hanging up mid-call.
      callDocUnsubRef.current = onSnapshot(doc(db, 'calls', callId), (snap) => {
        const data = snap.data()
        if (!data) return
        if (data.ringing) setRemoteRinging(true)
        if (data.status === 'accepted') setCallState((s) => (s === 'calling' ? 'connecting' : s))
        if (data.status === 'rejected' && !reachedActiveRef.current && !loggedOutcomeRef.current) {
          loggedOutcomeRef.current = true
          const outcome = data.reason === 'timeout' ? 'missed' : 'declined'
          const conversationId = generateConversationId(user.uid, partnerId)
          logCallMessage(conversationId, user.uid, partnerId, type, outcome).catch(console.error)
          setCallState('ended')
          setTimeout(() => setCallState('idle'), 2000)
        } else if (data.status === 'ended' && reachedActiveRef.current) {
          hangUp(true)
        }
      })
    } catch (err) {
      console.error('startCall error:', err)
      setError(err.message)
      setCallState('idle')
    }
  }, [user])

  const acceptCall = useCallback(async () => {
    if (!incomingCall) return
    try {
      setError(null)
      const { callId, type } = incomingCall
      setCallState('connecting') // hides the incoming banner (and its 30s ring timer) while the call connects
      isCallerRef.current = false
      reachedActiveRef.current = false
      loggedOutcomeRef.current = true // receiver never logs; caller's side handles the log

      const stream = await getLocalStream(type === 'video', true)
      localStreamRef.current = stream
      stream.getTracks().forEach(t => { t.enabled = true })
      attachStream(localVideoRef, stream)

      const { peerConnection, callData, cleanup } = await answerCall(callId, stream)
      callIdRef.current = callId
      peerConnectionRef.current = peerConnection
      cleanupRef.current = cleanup
      setCallPartner({ uid: callData.callerId })

      peerConnection.ontrack = (event) => {
        console.log('Got remote track (receiver):', event.track.kind, 'streams:', event.streams.length)
        if (event.streams[0]) {
          remoteStreamRef.current = event.streams[0]
        } else {
          if (!remoteStreamRef.current) remoteStreamRef.current = new MediaStream()
          remoteStreamRef.current.addTrack(event.track)
        }
        attachStream(remoteVideoRef, remoteStreamRef.current)
      }

      watchConnection(peerConnection)

      // Watch the call doc so we know immediately if the caller hangs up,
      // rather than waiting for slow ICE disconnect detection.
      callDocUnsubRef.current = onSnapshot(doc(db, 'calls', callId), (snap) => {
        const data = snap.data()
        if (data?.status === 'ended') {
          hangUp(true)
        }
      })

      setCallState('active')
      reachedActiveRef.current = true
      setIncomingCall(null)
    } catch (err) {
      console.error('acceptCall error:', err)
      setError(err.message)
      setCallState('idle')
    }
  }, [incomingCall])

  const rejectIncomingCall = useCallback(async (reason = 'declined') => {
    if (incomingCall) {
      await rejectCall(incomingCall.callId, reason)
      setIncomingCall(null)
      setCallState('idle')
    }
  }, [incomingCall])

  const toggleScreenShare = useCallback(async () => {
    const peerConnection = peerConnectionRef.current
    if (!peerConnection) return

    if (!isScreenSharing) {
      try {
        const hasSender = peerConnection.getSenders().some(s => s.track && s.track.kind === 'video')
        if (!hasSender) { toast('Screen sharing works in video calls. Start a video call first.'); return }
        let screenStream
        if (navigator.mediaDevices?.getDisplayMedia) {
          screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true })
        } else {
          // Android app: use the phone's own screen capture
          const native = await startNativeShare(() => revertToCamera())
          nativeStopRef.current = native.stop
          screenStream = native.stream
        }
        const screenTrack = screenStream.getVideoTracks()[0]
        screenStreamRef.current = screenStream

        const sender = peerConnection.getSenders().find(s => s.track && s.track.kind === 'video')
        if (sender) {
          cameraTrackRef.current = sender.track
          await sender.replaceTrack(screenTrack)
        }
        attachStream(localVideoRef, screenStream)
        setIsScreenSharing(true)

        // Auto-revert if the user stops sharing via the browser's own UI
        screenTrack.onended = () => {
          revertToCamera()
        }
      } catch (err) {
        console.warn('Screen share failed or was cancelled:', err.message)
        if (err.message && err.message !== 'cancelled' && err.name !== 'NotAllowedError') toast.error(err.message)
      }
    } else {
      revertToCamera()
    }
  }, [isScreenSharing])

  const revertToCamera = useCallback(() => {
    const peerConnection = peerConnectionRef.current
    const cameraTrack = cameraTrackRef.current
    if (peerConnection && cameraTrack) {
      const sender = peerConnection.getSenders().find(s => s.track && s.track.kind === 'video')
      if (sender) sender.replaceTrack(cameraTrack)
      attachStream(localVideoRef, localStreamRef.current)
    }
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach(t => t.stop())
      screenStreamRef.current = null
    }
    if (nativeStopRef.current) { nativeStopRef.current(); nativeStopRef.current = null }
    setIsScreenSharing(false)
  }, [])

  const hangUp = useCallback(async (fromRemote = false) => {
    localStreamRef.current?.getTracks().forEach(t => t.stop())
    screenStreamRef.current?.getTracks().forEach(t => t.stop())
    screenStreamRef.current = null
    if (nativeStopRef.current) { nativeStopRef.current(); nativeStopRef.current = null }
    cameraTrackRef.current = null
    setIsScreenSharing(false)
    if (callDocUnsubRef.current) { callDocUnsubRef.current(); callDocUnsubRef.current = null }
    if (cleanupRef.current) cleanupRef.current()
    if (callIdRef.current && !fromRemote) await endCall(callIdRef.current, peerConnectionRef.current)
    else if (peerConnectionRef.current) peerConnectionRef.current.close()

    if (isCallerRef.current && !loggedOutcomeRef.current && currentReceiverIdRef.current) {
      loggedOutcomeRef.current = true
      const conversationId = generateConversationId(user.uid, currentReceiverIdRef.current)
      if (reachedActiveRef.current && callStartTimeRef.current) {
        const durationSeconds = Math.round((Date.now() - callStartTimeRef.current) / 1000)
        logCallMessage(conversationId, user.uid, currentReceiverIdRef.current, callType, 'completed', durationSeconds).catch(console.error)
      } else {
        logCallMessage(conversationId, user.uid, currentReceiverIdRef.current, callType, 'cancelled').catch(console.error)
        if (callIdRef.current) notifyPush({ type: 'callCancel', callId: callIdRef.current, toUid: currentReceiverIdRef.current })
      }
    }

    setCallState('ended')
    setCallPartner(null)
    setIncomingCall(null)
    peerConnectionRef.current = null
    localStreamRef.current = null
    callIdRef.current = null
    isCallerRef.current = false
    reachedActiveRef.current = false
    callStartTimeRef.current = null
    currentReceiverIdRef.current = null
    setTimeout(() => setCallState('idle'), 2000)
  }, [user, callType])

  const toggleMute = useCallback(() => {
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach(t => { t.enabled = !t.enabled })
      setIsMuted(p => !p)
    }
  }, [])

  const toggleCamera = useCallback(() => {
    if (localStreamRef.current) {
      localStreamRef.current.getVideoTracks().forEach(t => { t.enabled = !t.enabled })
      setIsCameraOff(p => !p)
    }
  }, [])

  const formatDuration = (secs) => {
    const m = Math.floor(secs / 60)
    const s = secs % 60
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  }

  hangUpRef.current = hangUp

  // Caller hears a soft "ringing" tone while waiting; stops when answered / ended
  useEffect(() => {
    if (callState === 'calling') startRingback()
    else stopRingback()
    if (callState === 'idle') setRemoteRinging(false)
    return () => stopRingback()
  }, [callState])

  // Nobody picks up within 45s -> the call ends as "missed"
  useEffect(() => {
    if (callState !== 'calling') return
    const t = setTimeout(() => { if (callIdRef.current) rejectCall(callIdRef.current, 'timeout').catch(() => {}) }, 45000)
    return () => clearTimeout(t)
  }, [callState])

  // Answered but never managed to connect within 25s -> stop instead of hanging forever
  useEffect(() => {
    if (callState !== 'connecting') return
    const t = setTimeout(() => {
      setError("Couldn't connect the call. Please check both connections and try again.")
      hangUpRef.current?.()
    }, 25000)
    return () => clearTimeout(t)
  }, [callState])

  // Small live read-out shown in the call screen, so we can see exactly where a call is stuck
  useEffect(() => {
    if (callState === 'idle') { setDiag(''); return }
    const t = setInterval(async () => {
      const pc = peerConnectionRef.current
      const ls = localStreamRef.current
      const rs = remoteStreamRef.current
      let sent = 0, recv = 0, via = '-', relayCands = 0
      try {
        const st = await pc?.getStats()
        const byId = {}
        st?.forEach((r) => { byId[r.id] = r; if (r.type === 'local-candidate' && r.candidateType === 'relay') relayCands++ })
        st?.forEach((r) => { if (r.type === 'candidate-pair' && (r.selected || r.nominated) && r.state === 'succeeded') via = byId[r.localCandidateId]?.candidateType || via })
        st?.forEach((r) => { if (r.kind === 'audio') { if (r.type === 'outbound-rtp') sent += r.bytesSent || 0; if (r.type === 'inbound-rtp') recv += r.bytesReceived || 0 } })
      } catch { /* ignore */ }
      const mic = ls?.getAudioTracks()[0]
      setDiag([
        pc ? `ice:${pc.iceConnectionState}` : 'ice:-',
        `mic:${ls ? ls.getAudioTracks().length : 0}${mic ? (mic.enabled && !mic.muted ? '' : '(off)') : ''}`,
        `remote-audio:${rs ? rs.getAudioTracks().length : 0}`,
        `sent:${Math.round(sent / 1024)}KB`,
        `heard:${Math.round(recv / 1024)}KB`,
        `via:${via}`,
        `turn:${turnStatus()}`,
        `relayCand:${relayCands}`,
      ].join('  '))
    }, 1000)
    return () => clearInterval(t)
  }, [callState])

  return {
    diag, remoteRinging, captions,
    callState, callType, callPartner, incomingCall,
    isMuted, isCameraOff, isScreenSharing, error,
    localVideoRef, remoteVideoRef, remoteStreamRef,
    callDuration, formatDuration,
    startCall, acceptCall, rejectIncomingCall, hangUp,
    toggleMute, toggleCamera, toggleScreenShare,
  }
}
