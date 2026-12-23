const CLOUD_NAME = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME
const UPLOAD_PRESET = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET
const UPLOAD_URL = `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/upload`

export const uploadToCloudinary = async (file, type, onProgress = null) => {
  const formData = new FormData()
  formData.append('file', file)
  formData.append('upload_preset', UPLOAD_PRESET)
  formData.append('folder', `teenz_chatroom/${type}s`)

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', UPLOAD_URL)
    xhr.upload.onprogress = (e) => {
      if (onProgress && e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100))
    }
    xhr.onload = () => {
      if (xhr.status === 200) resolve(JSON.parse(xhr.responseText).secure_url)
      else reject(new Error(JSON.parse(xhr.responseText).error?.message || 'Upload failed'))
    }
    xhr.onerror = () => reject(new Error('Network error'))
    xhr.send(formData)
  })
}

// ---- private files: scrambled bytes are stored as "raw" files; if the file host refuses raw files,
// they are tucked inside a tiny valid picture (PNG) instead, which every Cloudinary account accepts ----
const crcTable = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0 } return t })()
const crc32 = (buf) => { let c = 0xffffffff; for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
const TINY_PNG = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0))
const u32 = (n) => new Uint8Array([(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255])

export const wrapInPng = async (blob) => {
  const data = new Uint8Array(await blob.arrayBuffer())
  const type = new TextEncoder().encode('opAq')
  const body = new Uint8Array(4 + data.length); body.set(type, 0); body.set(data, 4)
  const chunk = new Uint8Array(12 + data.length)
  chunk.set(u32(data.length), 0); chunk.set(body, 4); chunk.set(u32(crc32(body)), 8 + data.length)
  const head = TINY_PNG.subarray(0, TINY_PNG.length - 12), iend = TINY_PNG.subarray(TINY_PNG.length - 12)
  return new Blob([head, chunk, iend], { type: 'image/png' })
}

/** If downloaded bytes are a PNG wrapper, return the hidden scrambled bytes; otherwise the bytes as they are. */
export const unwrapPng = (buf) => {
  const b = new Uint8Array(buf)
  if (!(b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47)) return buf
  let o = 8
  while (o + 12 <= b.length) {
    const len = ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0
    const t = String.fromCharCode(b[o + 4], b[o + 5], b[o + 6], b[o + 7])
    if (t === 'opAq') return b.slice(o + 8, o + 8 + len).buffer
    o += 12 + len
  }
  return buf
}

const postForm = (url, blob, name, onProgress) => new Promise((resolve, reject) => {
  const formData = new FormData()
  formData.append('file', blob, name)
  formData.append('upload_preset', UPLOAD_PRESET)
  formData.append('folder', 'teenz_chatroom/private')
  const xhr = new XMLHttpRequest()
  xhr.open('POST', url)
  xhr.upload.onprogress = (e) => { if (onProgress && e.lengthComputable) onProgress(e.loaded / e.total) }
  xhr.onload = () => {
    let j = {}; try { j = JSON.parse(xhr.responseText) } catch { /* ignore */ }
    if (xhr.status === 200 && j.secure_url) resolve(j.secure_url)
    else { const er = new Error(j.error?.message || 'Upload failed'); er.refused = true; reject(er) }
  }
  xhr.onerror = () => reject(new Error('Network error'))
  xhr.send(formData)
})

const WRAP_KEY = 'amiko_png_wrap'
/** Uploads an already-locked piece of a private file. Cloudinary only ever stores scrambled bytes. */
export const uploadEncryptedBlob = async (blob, onProgress = null) => {
  let wrapFirst = false
  try { wrapFirst = localStorage.getItem(WRAP_KEY) === '1' } catch { /* ignore */ }
  const viaRaw = () => postForm(`https://api.cloudinary.com/v1_1/${CLOUD_NAME}/raw/upload`, blob, 'private.bin', onProgress)
  const viaPng = async () => postForm(`https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`, await wrapInPng(blob), 'private.png', onProgress)
  const order = wrapFirst ? [viaPng, viaRaw] : [viaRaw, viaPng]
  let first
  for (let i = 0; i < order.length; i++) {
    try {
      const url = await order[i]()
      if (order[i] === viaPng) { try { localStorage.setItem(WRAP_KEY, '1') } catch { /* ignore */ } }
      return url
    } catch (e) {
      if (!e.refused) throw e // a network problem: just retry later
      first = first || e
    }
  }
  throw first
}

export const uploadAvatar = async (file) => {
  if (file.size > 10 * 1024 * 1024) throw new Error('Profile photo must be under 10MB')
  const formData = new FormData()
  formData.append('file', file)
  formData.append('upload_preset', UPLOAD_PRESET)
  formData.append('folder', 'teenz_chatroom/avatars')
  const res = await fetch(UPLOAD_URL, { method: 'POST', body: formData })
  const data = await res.json()
  if (!res.ok) throw new Error(data.error?.message || 'Avatar upload failed')
  return data.secure_url
}

export const uploadStoryMedia = async (file, type) => uploadToCloudinary(file, type)
