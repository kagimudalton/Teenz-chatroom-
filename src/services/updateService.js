import { isNativeApp } from '../utils/platform.js'

const REPO = import.meta.env.VITE_UPDATE_REPO || 'kagimudalton/Teenz-chatroom-'
export const CURRENT_BUILD = Number(import.meta.env.VITE_BUILD_NUM) || 0

/** Ask GitHub if a newer app build exists. Returns { build, url } or null. */
export const checkForUpdate = async () => {
  if (!isNativeApp() || !CURRENT_BUILD) return null
  const res = await fetch(`https://api.github.com/repos/${REPO}/releases/tags/latest`, { headers: { Accept: 'application/vnd.github+json' } })
  if (!res.ok) throw new Error('Update server answered ' + res.status)
  const rel = await res.json()
  const build = Number((/build=(\d+)/.exec(rel.body || '') || [])[1] || 0)
  const asset = (rel.assets || []).find((a) => a.name.endsWith('.apk'))
  if (build > CURRENT_BUILD && asset) return { build, url: asset.browser_download_url }
  return null
}

/** Hands the APK link to the phone's browser, which downloads it and offers to install. */
export const startUpdate = (url) => { window.location.href = url }
