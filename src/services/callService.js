import { notifyPush } from './pushService.js'
import { doc, collection, setDoc, getDoc, updateDoc, addDoc, onSnapshot, serverTimestamp, query, where } from 'firebase/firestore'
import { db } from './firebase.js'

const STUN_SERVERS = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun3.l.google.com:19302' },
    { urls: 'stun:stun4.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
    // free public relays: a last-resort so far-away calls (different networks / mobile data) still connect even when your own TURN is missing
    { urls: ['turn:openrelay.metered.ca:80', 'turn:openrelay.metered.ca:443', 'turn:openrelay.metered.ca:443?transport=tcp', 'turns:openrelay.metered.ca:443?transport=tcp'], username: 'openrelayproject', credential: 'openrelayproject' },
]

// Optional TURN relay (needed for calls between phones on mobile data). Set VITE_TURN_API_URL to the
// credentials URL from your TURN provider (e.g. Metered: https://YOURAPP.metered.live/api/v1/turn/credentials?apiKey=KEY).
let cachedIce = null
let cachedAt = 0
let turnState = (import.meta.env.VITE_TURN_API_URL || import.meta.env.VITE_TURN_HOST) ? 'untested' : 'not-set'
/** Short text for the call screen: not-set / static / ok / failed-… */
export const turnStatus = () => turnState
export const getIceConfig = async () => {
  // Option 1: fixed username/password. VITE_TURN_HOST = e.g. something.relay.metered.ca (host only, no turn: prefix)
  const host = (import.meta.env.VITE_TURN_HOST || '').trim().replace(/^turns?:/, '').replace(/:\d+.*$/, '')
  const user = import.meta.env.VITE_TURN_USERNAME
  const pass = import.meta.env.VITE_TURN_CREDENTIAL
  if (host && user && pass) {
    turnState = 'static'
    return {
      iceServers: [
        ...STUN_SERVERS,
        { urls: `turn:${host}:80`, username: user, credential: pass },
        { urls: `turn:${host}:80?transport=tcp`, username: user, credential: pass },
        { urls: `turn:${host}:443`, username: user, credential: pass },
        { urls: `turns:${host}:443?transport=tcp`, username: user, credential: pass },
      ],
      iceCandidatePoolSize: 4,
    }
  }
  // Option 2: a credentials URL from the provider
  const url = import.meta.env.VITE_TURN_API_URL
  if (url) {
    if (cachedIce && Date.now() - cachedAt < 10 * 60 * 1000) { turnState = 'ok'; return { iceServers: cachedIce, iceCandidatePoolSize: 4 } }
    try {
      const ctl = new AbortController()
      const t = setTimeout(() => ctl.abort(), 4000)
      const res = await fetch(url, { signal: ctl.signal })
      clearTimeout(t)
      if (!res.ok) turnState = `failed-http${res.status}`
      const list = await res.json()
      if (Array.isArray(list) && list.length) {
        turnState = 'ok'
        cachedIce = [...STUN_SERVERS, ...list]
        cachedAt = Date.now()
        return { iceServers: cachedIce, iceCandidatePoolSize: 4 }
      }
    } catch (err) {
      turnState = 'failed-' + (err?.name === 'AbortError' ? 'timeout' : 'network')
      console.warn('TURN credentials unavailable, using STUN only:', err)
    }
  }
  if (turnState === 'untested') turnState = 'failed-empty'
  return { iceServers: STUN_SERVERS, iceCandidatePoolSize: 4 }
}

export const initiateCall = async (callerId, receiverId, type = 'video', localStream) => {
  const callRef = doc(collection(db, 'calls'))
  const callId = callRef.id
  const peerConnection = new RTCPeerConnection(await getIceConfig())

  peerConnection.onicecandidate = async (event) => {
    if (event.candidate) {
      await addDoc(collection(db, 'calls', callId, 'callerCandidates'), {
        ...event.candidate.toJSON(), createdAt: serverTimestamp(),
      })
    }
  }

  // Log connection state for debugging
  peerConnection.onconnectionstatechange = () => {
    console.log('Call connection state:', peerConnection.connectionState)
  }

  peerConnection.onicegatheringstatechange = () => {
    console.log('ICE gathering state:', peerConnection.iceGatheringState)
  }

  // CRITICAL: local tracks must be added BEFORE creating the offer, or the
  // offer negotiates as receive-only — the caller's own mic/camera never
  // gets sent, so the other person hears/sees nothing from this side.
  if (localStream) {
    localStream.getTracks().forEach((track) => {
      peerConnection.addTrack(track, localStream)
    })
  }

  // captions channel is created AFTER the audio/video tracks so it can never disturb how they are negotiated
  try { peerConnection._captions = peerConnection.createDataChannel('captions', { negotiated: true, id: 7 }) } catch { /* captions just stay off */ }

  const offerDescription = await peerConnection.createOffer({
    offerToReceiveAudio: true,
    offerToReceiveVideo: type === 'video',
  })
  await peerConnection.setLocalDescription(offerDescription)

  await setDoc(callRef, {
    callId, callerId, receiverId, type,
    status: 'calling',
    offer: { type: offerDescription.type, sdp: offerDescription.sdp },
    createdAt: serverTimestamp(),
  })

  // Candidates can arrive before the answer; hold them until the remote description is set (otherwise they are lost)
  const pendingCandidates = []
  let settingAnswer = false
  const flushCandidates = () => {
    while (pendingCandidates.length) peerConnection.addIceCandidate(new RTCIceCandidate(pendingCandidates.shift())).catch(console.warn)
  }

  const unsubscribeAnswer = onSnapshot(callRef, async (snap) => {
    const data = snap.data()
    if (!peerConnection.currentRemoteDescription && !settingAnswer && data?.answer) {
      settingAnswer = true
      try {
        await peerConnection.setRemoteDescription(new RTCSessionDescription(data.answer))
        flushCandidates()
      } catch (err) { console.warn('setRemoteDescription failed:', err) }
    }
    if (data?.status === 'rejected' || data?.status === 'ended') {
      peerConnection.close()
    }
  })

  const unsubscribeReceiverCandidates = onSnapshot(
    collection(db, 'calls', callId, 'receiverCandidates'),
    (snapshot) => {
      snapshot.docChanges().forEach((change) => {
        if (change.type === 'added') {
          const cand = change.doc.data()
          if (peerConnection.remoteDescription) peerConnection.addIceCandidate(new RTCIceCandidate(cand)).catch(console.warn)
          else pendingCandidates.push(cand)
        }
      })
    }
  )

  notifyPush({ type: 'call', callId, toUid: receiverId })
  return { callId, peerConnection, cleanup: () => { unsubscribeAnswer(); unsubscribeReceiverCandidates() } }
}

export const answerCall = async (callId, localStream) => {
  const callRef = doc(db, 'calls', callId)
  const callSnap = await getDoc(callRef)
  if (!callSnap.exists()) throw new Error('Call not found.')

  const callData = callSnap.data()
  const peerConnection = new RTCPeerConnection(await getIceConfig())

  peerConnection.onicecandidate = async (event) => {
    if (event.candidate) {
      await addDoc(collection(db, 'calls', callId, 'receiverCandidates'), {
        ...event.candidate.toJSON(), createdAt: serverTimestamp(),
      })
    }
  }

  peerConnection.onconnectionstatechange = () => {
    console.log('Answer connection state:', peerConnection.connectionState)
  }

  // CRITICAL: local tracks must be added BEFORE creating the answer. The SDP
  // answer is generated from whatever tracks exist on the peer connection at
  // that moment — adding them afterward means the answer negotiates as
  // receive-only (or broken) media, which is why nobody could hear anything.
  if (localStream) {
    localStream.getTracks().forEach((track) => {
      peerConnection.addTrack(track, localStream)
    })
  }

  await peerConnection.setRemoteDescription(new RTCSessionDescription(callData.offer))
  try { peerConnection._captions = peerConnection.createDataChannel('captions', { negotiated: true, id: 7 }) } catch { /* captions just stay off */ }
  const answerDescription = await peerConnection.createAnswer()
  await peerConnection.setLocalDescription(answerDescription)

  await updateDoc(callRef, {
    answer: { type: answerDescription.type, sdp: answerDescription.sdp },
    status: 'accepted',
    answeredAt: serverTimestamp(),
  })

  const unsubscribeCallerCandidates = onSnapshot(
    collection(db, 'calls', callId, 'callerCandidates'),
    (snapshot) => {
      snapshot.docChanges().forEach((change) => {
        if (change.type === 'added') {
          peerConnection.addIceCandidate(new RTCIceCandidate(change.doc.data())).catch(console.warn)
        }
      })
    }
  )

  return { peerConnection, callData, cleanup: unsubscribeCallerCandidates }
}

export const rejectCall = async (callId, reason = 'declined') => {
  await updateDoc(doc(db, 'calls', callId), { status: 'rejected', reason, endedAt: serverTimestamp() })
}

export const endCall = async (callId, peerConnection) => {
  if (peerConnection) peerConnection.close()
  try {
    await updateDoc(doc(db, 'calls', callId), { status: 'ended', endedAt: serverTimestamp() })
  } catch (err) {
    console.warn('endCall error:', err)
  }
}

export const subscribeToIncomingCalls = (userId, callback) => {
  const q = query(collection(db, 'calls'), where('receiverId', '==', userId), where('status', '==', 'calling'))
  return onSnapshot(q, (snapshot) => {
    snapshot.docChanges().forEach((change) => {
      if (change.type === 'added') {
        const data = change.doc.data()
        const created = data.createdAt?.toMillis?.()
        if (created && Date.now() - created > 60000) return // ignore old abandoned calls
        callback({ callId: change.doc.id, ...data })
      }
    })
  })
}

export const turnConfigured = () => !!((import.meta.env.VITE_TURN_HOST || '').trim() || import.meta.env.VITE_TURN_API_URL)

export const getLocalStream = async (videoEnabled = true, audioEnabled = true) => {
  try {
    const constraints = {
      audio: audioEnabled ? {
        echoCancellation: true,
        noiseSuppression: true,
        sampleRate: 44100,
        channelCount: 1,
      } : false,
      video: videoEnabled ? {
        width: { ideal: 1920 },
        height: { ideal: 1080 },
        frameRate: { ideal: 30 },
        facingMode: 'user',
      } : false,
    }
    let stream
    try {
      stream = await navigator.mediaDevices.getUserMedia(constraints)
    } catch (e) {
      // Camera busy / would not start ("Timeout starting video source"): keep the call alive with sound only
      if (videoEnabled && audioEnabled && (e.name === 'NotReadableError' || e.name === 'AbortError' || /video source|Could not start/i.test(e.message || ''))) {
        stream = await navigator.mediaDevices.getUserMedia({ audio: constraints.audio, video: false })
        stream._noCamera = true
      } else throw e
    }
    
    // Ensure audio tracks are enabled
    stream.getAudioTracks().forEach(track => {
      track.enabled = true
      console.log('Audio track:', track.label, 'enabled:', track.enabled)
    })
    
    return stream
  } catch (error) {
    console.error('getLocalStream error:', error)
    if (error.name === 'NotAllowedError') throw new Error('Camera/microphone access denied. Please allow permissions and try again.')
    if (error.name === 'NotFoundError') throw new Error('No camera or microphone found.')
    throw error
  }
}

export const addStreamToPeerConnection = (peerConnection, stream) => {
  stream.getTracks().forEach((track) => {
    console.log('Adding track to peer connection:', track.kind, track.label)
    peerConnection.addTrack(track, stream)
  })
}

// Tell the caller "this phone is ringing"
export const markCallRinging = (callId) => updateDoc(doc(db, 'calls', callId), { ringing: true }).catch(() => {})
