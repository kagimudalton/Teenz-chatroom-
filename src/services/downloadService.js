const REPO = import.meta.env.VITE_UPDATE_REPO || 'kagimudalton/Teenz-chatroom-'
const RELEASES = `https://github.com/${REPO}/releases`
const CACHE = 'amiko_dl_cache'

/** Finds the newest Android (.apk) and Windows (.exe) downloads on GitHub. Falls back to the releases page. */
export const getDownloads = async () => {
  try {
    const c = JSON.parse(sessionStorage.getItem(CACHE) || 'null')
    if (c && Date.now() - c.t < 10 * 60 * 1000) return c.v
  } catch { /* ignore */ }
  const out = { apk: `${RELEASES}/latest`, exe: RELEASES, apkMb: null, exeMb: null }
  try {
    const res = await fetch(`https://api.github.com/repos/${REPO}/releases?per_page=15`, { headers: { Accept: 'application/vnd.github+json' } })
    if (res.ok) {
      const rels = await res.json()
      for (const r of rels) {
        for (const a of r.assets || []) {
          if (a.name.endsWith('.apk') && out.apkMb == null) { out.apk = a.browser_download_url; out.apkMb = Math.round(a.size / 1048576) }
          if (a.name.endsWith('.exe') && out.exeMb == null) { out.exe = a.browser_download_url; out.exeMb = Math.round(a.size / 1048576) }
        }
      }
    }
  } catch { /* offline or rate limited: the fallbacks above still work */ }
  try { sessionStorage.setItem(CACHE, JSON.stringify({ t: Date.now(), v: out })) } catch { /* ignore */ }
  return out
}

export const platformKind = () => {
  const ua = navigator.userAgent || ''
  if (/android/i.test(ua)) return 'android'
  if (/iphone|ipad|ipod/i.test(ua)) return 'ios'
  if (/windows/i.test(ua) && !/phone/i.test(ua)) return 'windows'
  return 'other'
}
