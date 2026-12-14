import { useState } from 'react'
import { doc, getDoc } from 'firebase/firestore'
import { db } from '../../services/firebase.js'
import { useAuth } from '../../features/auth/AuthContext.jsx'
import { isNativeApp, getNativePlugin } from '../../utils/platform.js'
import { apiBase, setApiBase, DEFAULT_API } from '../../utils/apiBase.js'
import { registerPush, sendTestPush, lastPushProblem } from '../../services/pushService.js'
import { alarmPermissions, openAlarmSettings, lastUnlock } from '../../services/nativeNotify.js'

const withTimeout = (p, ms, label) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(label || 'timed out')), ms))])

/** Checks every link of the notification chain and says which one is broken, in plain words. */
const NotificationDoctor = ({ onClose }) => {
  const { user } = useAuth()
  const [rows, setRows] = useState([])
  const [running, setRunning] = useState(false)
  const [server, setServer] = useState(() => apiBase() || DEFAULT_API)
  const add = (r) => setRows((x) => [...x, r])

  const run = async () => {
    setRows([]); setRunning(true)
    setApiBase(server === DEFAULT_API ? '' : server)
    const ok = (t, d) => add({ s: 'ok', t, d })
    const bad = (t, d) => add({ s: 'bad', t, d })
    const warn = (t, d) => add({ s: 'warn', t, d })
    try {
      // 1 phone app
      if (!isNativeApp()) { bad('Phone app', 'Notifications when the app is closed only work in the installed phone app (the APK), not in the browser.'); return }
      ok('Phone app', 'You are using the installed app.')

      // 2 permission
      const P = getNativePlugin('PushNotifications')
      if (!P) bad('Push piece', 'This build of the app has no push piece. Install the newest APK.')
      else {
        const perm = await P.checkPermissions().catch(() => ({}))
        if (perm.receive === 'granted') ok('Permission', 'Notifications are allowed.')
        else { bad('Permission', 'Notifications are blocked. Tap "Turn on notifications" in Settings, or open Android Settings > Apps > Amiko > Notifications and allow them.'); const a = await alarmPermissions(); if (a?.notifications === false) openAlarmSettings('notifications') }
      }

      // 3 server reachable
      let health = null
      try {
        const r = await withTimeout(fetch(`${apiBase()}/api/push`), 9000, 'no answer in 9 seconds')
        health = await r.json()
      } catch (e) {
        bad('Reaching the server', `This phone cannot reach ${apiBase()} (${e.message}). That alone stops every notification. Try: switch between Wi-Fi and mobile data, set Private DNS to Off or Automatic, or type the correct address (see Vercel > your project > Domains) in the box below and run the check again.`)
      }
      if (health) {
        if (health.ok) ok('Server', 'The server is up and can talk to Firebase.')
        else if (!health.hasServiceAccount) bad('Server key', 'The server has no Firebase service account. In Vercel > Settings > Environment Variables, add FIREBASE_SERVICE_ACCOUNT (the whole JSON from Firebase > Project settings > Service accounts), then Redeploy.')
        else bad('Server', `The server answered but reports a problem: ${health.problem || 'unknown'}`)
      }

      // 4 phone registered
      let tokens = 0
      try { tokens = ((await getDoc(doc(db, 'users', user.uid))).data()?.fcmTokens || []).length } catch { /* ignore */ }
      if (tokens > 0) ok('Phone address', `This account has ${tokens} registered phone${tokens > 1 ? 's' : ''}.`)
      else {
        warn('Phone address', 'No phone is registered yet. Registering now...')
        const r = await registerPush(user.uid)
        if (r === 'ok') ok('Phone address', 'Registered just now.'); else bad('Phone address', r)
      }

      // 5 real test
      if (health?.ok) {
        try {
          const r = await withTimeout(sendTestPush(), 15000, 'no answer in 15 seconds')
          if (r.problem) bad('Test notification', r.problem)
          else if (r.errors?.length) {
            const e = String(r.errors[0])
            const hint = /not.registered|NotRegistered|registration-token/i.test(e) ? 'This phone address is old. Tap "Turn on notifications" again; if it keeps happening, sign out and in.'
              : /sender.?id|mismatch/i.test(e) ? 'The app was built with a different Firebase project than the server. google-services.json and FIREBASE_SERVICE_ACCOUNT must be from the SAME Firebase project.'
              : /permission|PERMISSION_DENIED|auth/i.test(e) ? 'Firebase refused the server. Enable "Firebase Cloud Messaging API" in Google Cloud for this project, and use a service account from the same project.'
              : 'See the message above.'
            bad('Test notification', `Google said: ${e}. ${hint}`)
          } else ok('Test notification', `Sent to ${r.sent} phone(s)${r.removedOld ? ` and cleaned out ${r.removedOld} old one(s) from earlier installs` : ''}. Close the app now: it should arrive within seconds. If it does not, set battery to "Unrestricted" (below).`)
        } catch (e) { bad('Test notification', e.message) }
      }

      // 6 earlier failures
      const last = lastPushProblem()
      try {
        const why = await lastUnlock()
        if (why) {
          const [reason, at] = why.split(' @')
          const when = at ? new Date(+at).toLocaleString() : ''
          if (reason === 'ok') ok('Message text in alerts', `The last alert (${when}) showed the real message.`)
          else warn('Message text in alerts', `The last alert (${when}) showed no message text. Reason: ${reason}`)
        }
      } catch { /* old build */ }
      if (last) warn('Last message alert', `The last alert for a message you sent failed ${new Date(last.at).toLocaleString()}: ${last.msg}`)

      // 7 battery
      warn('Battery saver', 'Many phones stop apps in the background. Open Android Settings > Apps > Amiko > Battery and choose "Unrestricted" (on Tecno/Infinix/Xiaomi/Oppo also allow Autostart and lock the app in Recents).')
    } catch (e) {
      bad('Check stopped', e.message || String(e))
    } finally { setRunning(false) }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header"><h2>🩺 Fix notifications</h2><button className="modal-close" onClick={onClose}>✕</button></div>
        <div className="profile-content" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <label className="set-hint" style={{ margin: 0 }}>Server address (change only if the check says the phone cannot reach it)</label>
          <input value={server} onChange={(e) => setServer(e.target.value)} placeholder={DEFAULT_API} autoCapitalize="off" autoCorrect="off" />
          <button className="auth-submit-btn" onClick={run} disabled={running}>{running ? 'Checking…' : rows.length ? 'Check again' : 'Run the check'}</button>
          {rows.map((r, i) => (
            <div key={i} className={`doc-row ${r.s}`}>
              <b>{r.s === 'ok' ? '✅' : r.s === 'bad' ? '❌' : '⚠️'} {r.t}</b>
              <div>{r.d}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
export default NotificationDoctor
