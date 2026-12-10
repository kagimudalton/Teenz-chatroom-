import { useState, useRef, useEffect } from 'react'

const BAR_COUNT = 28

// Cache decoded peaks per URL so re-renders / re-mounts don't re-fetch and re-decode audio.
const peaksCache = new Map()

const decodePeaks = async (url) => {
  if (peaksCache.has(url)) return peaksCache.get(url)

  const AudioCtx = window.AudioContext || window.webkitAudioContext
  const audioCtx = new AudioCtx()
  try {
    const res = await fetch(url)
    const arrayBuffer = await res.arrayBuffer()
    const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer)
    const rawData = audioBuffer.getChannelData(0)
    const blockSize = Math.floor(rawData.length / BAR_COUNT)
    const peaks = []
    for (let i = 0; i < BAR_COUNT; i++) {
      const start = i * blockSize
      let sum = 0
      for (let j = 0; j < blockSize; j++) {
        sum += Math.abs(rawData[start + j] || 0)
      }
      peaks.push(sum / blockSize)
    }
    const max = Math.max(...peaks, 0.0001)
    const normalized = peaks.map(p => Math.max(8, (p / max) * 100))
    peaksCache.set(url, normalized)
    return normalized
  } finally {
    audioCtx.close().catch(() => {})
  }
}

const VoiceMessagePlayer = ({ mediaURL }) => {
  const [peaks, setPeaks] = useState(Array(BAR_COUNT).fill(20))
  const [isPlaying, setIsPlaying] = useState(false)
  const [progress, setProgress] = useState(0) // 0 to 1
  const [duration, setDuration] = useState(0)
  const [speed, setSpeed] = useState(1)
  const audioRef = useRef(null)
  const waveRef = useRef(null)
  const dragRef = useRef(false)
  const rafRef = useRef(null)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    decodePeaks(mediaURL).then(p => { if (mountedRef.current) setPeaks(p) }).catch(() => {})
    return () => { mountedRef.current = false }
  }, [mediaURL])

  useEffect(() => {
    return () => {
      cancelAnimationFrame(rafRef.current)
      if (audioRef.current) audioRef.current.pause()
    }
  }, [])

  const tick = () => {
    const audio = audioRef.current
    if (!audio) return
    if (audio.duration) setProgress(audio.currentTime / audio.duration)
    if (!audio.paused) rafRef.current = requestAnimationFrame(tick)
  }

  const togglePlay = () => {
    const audio = audioRef.current
    if (!audio) return
    if (audio.paused) {
      audio.playbackRate = speed
      audio.play()
      setIsPlaying(true)
      rafRef.current = requestAnimationFrame(tick)
    } else {
      audio.pause()
      setIsPlaying(false)
      cancelAnimationFrame(rafRef.current)
    }
  }

  const handleLoadedMetadata = () => {
    if (audioRef.current) setDuration(audioRef.current.duration || 0)
  }

  const handleEnded = () => {
    setIsPlaying(false)
    setProgress(0)
    cancelAnimationFrame(rafRef.current)
  }

  const seekTo = (clientX) => {
    const audio = audioRef.current
    const el = waveRef.current
    if (!audio || !el || !duration) return
    const r = el.getBoundingClientRect()
    const f = Math.min(1, Math.max(0, (clientX - r.left) / r.width))
    audio.currentTime = f * duration
    setProgress(f)
  }
  const onDown = (e) => { dragRef.current = true; try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* ignore */ } seekTo(e.clientX) }
  const onMove = (e) => { if (dragRef.current) seekTo(e.clientX) }
  const onUp = () => { dragRef.current = false }

  const cycleSpeed = () => {
    const next = speed === 1 ? 1.5 : speed === 1.5 ? 2 : 1
    setSpeed(next)
    if (audioRef.current) audioRef.current.playbackRate = next
  }

  const formatDuration = (secs) => {
    if (!secs || !isFinite(secs)) return '0:00'
    const m = Math.floor(secs / 60)
    const s = Math.floor(secs % 60).toString().padStart(2, '0')
    return `${m}:${s}`
  }

  const activeBarIndex = Math.floor(progress * BAR_COUNT)

  return (
    <div className="msg-audio-player">
      <button className="audio-play-btn" onClick={togglePlay}>
        {isPlaying ? '❚❚' : '▶'}
      </button>
      <audio
        ref={audioRef}
        src={mediaURL}
        style={{ display: 'none' }}
        onLoadedMetadata={handleLoadedMetadata}
        onEnded={handleEnded}
      />
      <div className="audio-waveform scrub" ref={waveRef} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} style={{ touchAction: 'none' }}>
        {peaks.map((h, i) => (
          <div
            key={i}
            className={`waveform-bar ${i <= activeBarIndex && (isPlaying || progress > 0) ? 'played' : ''}`}
            style={{ height: `${h}%` }}
          />
        ))}
        <span className="scrub-knob" style={{ left: `${progress * 100}%` }} />
      </div>
      <span className="audio-duration">{isPlaying || progress > 0 ? formatDuration(progress * duration) : formatDuration(duration)}</span>
      <button type="button" className="audio-speed" onClick={cycleSpeed} title="Playback speed">{speed}×</button>
    </div>
  )
}

export default VoiceMessagePlayer
