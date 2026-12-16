import { useEffect, useState } from 'react'
import { isNativeApp } from '../../utils/platform.js'
import { getDownloads, platformKind } from '../../services/downloadService.js'

const KEY = 'amiko_getapp'
const isStandalone = () => { try { return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true } catch { return false } }
const hidden = () => { try { const v = JSON.parse(localStorage.getItem(KEY) || 'null'); return v && (v.never || Date.now() - v.t < 7 * 24 * 3600 * 1000) } catch { return false } }

/** A calm, glassy card that offers the Android app on phones and the Windows app on PCs. Web visitors only. */
const GetAppCard = () => {
  const kind = platformKind()
  const [show, setShow] = useState(false)
  const [dl, setDl] = useState(null)

  useEffect(() => {
    if (isNativeApp() || isStandalone() || hidden() || (kind !== 'android' && kind !== 'windows')) return
    const t = setTimeout(() => { setShow(true); getDownloads().then(setDl) }, 7000)
    return () => clearTimeout(t)
  }, [kind])

  if (!show) return null
  const android = kind === 'android'
  const href = android ? dl?.apk : dl?.exe
  const mb = android ? dl?.apkMb : dl?.exeMb
  const later = (never) => { try { localStorage.setItem(KEY, JSON.stringify({ t: Date.now(), never: !!never })) } catch { /* ignore */ } setShow(false) }

  return (
    <aside className="getapp" role="complementary" aria-label="Get the Amiko app">
      <img className="getapp-icon" src="/icon-192.png" alt="" width="52" height="52" />
      <div className="getapp-txt">
        <b>{android ? 'Amiko for Android' : 'Amiko for Windows'}</b>
        <span>{android ? 'Calls that ring, alerts when the app is closed, and a smoother feel.' : 'Chat and call from your desktop with a faster, focused window.'}</span>
        <div className="getapp-actions">
          <a className="getapp-btn" href={href || '#'} onClick={() => setTimeout(() => later(false), 400)} download>{android ? 'Download APK' : 'Download for Windows'}{mb ? <small> · {mb} MB</small> : null}</a>
          <button type="button" onClick={() => later(false)}>Not now</button>
        </div>
        {android && <em>After downloading, tap the file and allow “install from this source” once.</em>}
      </div>
      <button type="button" className="getapp-x" aria-label="Don't show again" title="Don't show again" onClick={() => later(true)}>✕</button>
    </aside>
  )
}

export default GetAppCard
