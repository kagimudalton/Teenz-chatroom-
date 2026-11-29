// Sharp pictures everywhere: we never down-scale what people upload, and we ask for the big version of
// profile photos that come from Google (they are 96px by default, which looks blurry when enlarged).
const GOOGLE_RE = /=s\d+(-c)?$/

export const hdUrl = (url) => {
  if (!url) return url
  if (url.includes('googleusercontent.com')) return url.replace(GOOGLE_RE, '=s2048-c')
  return url // Cloudinary/other: the original file, untouched
}

// Right-sized (but 3x sharp for phone screens) version for small avatars so lists stay fast.
export const thumbUrl = (url, px = 48) => {
  if (!url) return url
  const target = Math.min(Math.round(px * 3), 1024)
  if (url.includes('googleusercontent.com')) return url.replace(GOOGLE_RE, `=s${target}-c`)
  if (url.includes('res.cloudinary.com') && url.includes('/upload/') && !/\/upload\/[^/]*(w_|c_|h_)/.test(url)) {
    return url.replace('/upload/', `/upload/c_fill,g_auto,w_${target},h_${target},q_auto:good,f_auto/`)
  }
  return url
}
