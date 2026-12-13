import { useEffect, useMemo, useState } from 'react'
import PhotoEditor from './PhotoEditor.jsx'

const QUALITIES = [
  { id: 'original', label: 'Original', max: 0, q: 1 },
  { id: 'high', label: 'High (2048px)', max: 2048, q: 0.9 },
  { id: 'saver', label: 'Data saver (1280px)', max: 1280, q: 0.75 },
]

const processImage = (file, rotation, quality) => new Promise((resolve, reject) => {
  if (rotation === 0 && quality.id === 'original') return resolve(file)
  const img = new Image()
  const url = URL.createObjectURL(file)
  img.onload = () => {
    let w = img.naturalWidth, h = img.naturalHeight
    const scale = quality.max ? Math.min(1, quality.max / Math.max(w, h)) : 1
    w = Math.round(w * scale); h = Math.round(h * scale)
    const swap = rotation % 180 !== 0
    const c = document.createElement('canvas')
    c.width = swap ? h : w; c.height = swap ? w : h
    const ctx = c.getContext('2d')
    ctx.translate(c.width / 2, c.height / 2)
    ctx.rotate((rotation * Math.PI) / 180)
    ctx.drawImage(img, -w / 2, -h / 2, w, h)
    URL.revokeObjectURL(url)
    c.toBlob((b) => b ? resolve(new File([b], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' })) : reject(new Error('Could not prepare the image')), 'image/jpeg', quality.q)
  }
  img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read the image')) }
  img.src = url
})

const fmt = (b) => b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.round(b / 1024) + ' KB'

/** Look at a photo/video before it is sent: rotate, pick quality, make it view-once. */
const MediaPreview = ({ file: originalFile, type, viewOnce: initialViewOnce, allowViewOnce = true, onSend, onCancel }) => {
  const [file, setFile] = useState(originalFile)
  const [editing, setEditing] = useState(false)
  const url = useMemo(() => URL.createObjectURL(file), [file])
  useEffect(() => () => URL.revokeObjectURL(url), [url])
  const [rotation, setRotation] = useState(0)
  const [qualityId, setQualityId] = useState('original')
  const [viewOnce, setViewOnce] = useState(!!initialViewOnce)
  const [busy, setBusy] = useState(false)
  const quality = QUALITIES.find((q) => q.id === qualityId)

  const send = async () => {
    setBusy(true)
    try {
      const out = type === 'image' ? await processImage(file, rotation, quality) : file
      onSend(out, viewOnce)
    } catch (e) { setBusy(false); alert(e.message) }
  }

  return (
    <div className="media-preview" onClick={(e) => e.stopPropagation()}>
      <div className="media-preview-top">
        <button type="button" onClick={onCancel} className="media-preview-x">✕</button>
        <span>{type === 'image' ? 'Photo' : 'Video'} · {fmt(file.size)}</span>
      </div>
      <div className="media-preview-stage">
        {type === 'image'
          ? <img src={url} alt="" style={{ transform: `rotate(${rotation}deg)` }} />
          : <video src={url} controls playsInline />}
      </div>
      <div className="media-preview-tools">
        {type === 'image' && (
          <>
            <button type="button" onClick={() => setEditing(true)}>✏️ Edit</button>
            <button type="button" onClick={() => setRotation((r) => (r + 270) % 360)}>⟲ Rotate left</button>
            <button type="button" onClick={() => setRotation((r) => (r + 90) % 360)}>⟳ Rotate right</button>
            <select value={qualityId} onChange={(e) => setQualityId(e.target.value)}>
              {QUALITIES.map((q) => <option key={q.id} value={q.id}>{q.label}</option>)}
            </select>
          </>
        )}
        {allowViewOnce && <label className="media-preview-once"><input type="checkbox" checked={viewOnce} onChange={(e) => setViewOnce(e.target.checked)} /> ① View once</label>}
        <button type="button" className="media-preview-send" disabled={busy} onClick={send}>{busy ? 'Preparing…' : 'Send ➤'}</button>
      </div>
      {editing && <PhotoEditor file={file} onCancel={() => setEditing(false)} onDone={(f) => { setFile(f); setRotation(0); setEditing(false) }} />}
    </div>
  )
}

export default MediaPreview
