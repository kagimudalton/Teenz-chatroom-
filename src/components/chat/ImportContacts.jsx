import { useState } from 'react'
import toast from 'react-hot-toast'
import { useAuth } from '../../features/auth/AuthContext.jsx'
import { useContacts } from '../../features/contacts/ContactsContext.jsx'
import { saveContact } from '../../services/contactsService.js'
import { parseVcf, matchVcf, buildMyVcf } from '../../services/findService.js'

/** Import a .vcf contacts file (from phone or PC) and save the people who are on Teenz. Also share my own card. */
const ImportContacts = ({ onDone }) => {
  const { user, userProfile } = useAuth()
  const { contacts } = useContacts()
  const [busy, setBusy] = useState(false)
  const [matches, setMatches] = useState(null)
  const [picked, setPicked] = useState({})

  const onFile = async (e) => {
    const f = e.target.files[0]; e.target.value = ''
    if (!f) return
    setBusy(true); setMatches(null)
    try {
      const entries = parseVcf(await f.text())
      if (!entries.length) { toast.error('No contacts found in that file'); return }
      const res = (await matchVcf(entries, user.uid)).filter((m) => !contacts[m.profile.uid])
      setMatches(res)
      setPicked(Object.fromEntries(res.map((m) => [m.profile.uid, true])))
      toast.success(`${entries.length} contacts read, ${res.length} new people on Teenz`)
    } catch (err) { toast.error('Could not read that file: ' + (err.message || '')) } finally { setBusy(false) }
  }

  const addSelected = async () => {
    setBusy(true)
    try {
      const chosen = matches.filter((m) => picked[m.profile.uid])
      for (const m of chosen) await saveContact(user.uid, m.profile.uid, m.name === m.profile.username ? '' : m.name)
      toast.success(`${chosen.length} contacts saved 🎉`)
      onDone?.()
    } catch { toast.error('Could not save some contacts') } finally { setBusy(false) }
  }

  const shareMine = async () => {
    const text = buildMyVcf({ username: userProfile?.username || 'Me', email: user.email, includeEmail: userProfile?.findByEmail !== false })
    const file = new File([text], `${userProfile?.username || 'me'}.vcf`, { type: 'text/vcard' })
    try {
      if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: 'My Teenz contact' }); return }
    } catch { /* fall through to download */ }
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click()
  }

  return (
    <div style={{ padding: '4px 4px 12px' }}>
      <p style={{ fontSize: '.85rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
        Export your contacts as a <b>.vcf</b> file (phone: Contacts app → Share / Export, PC: from your address book or Google Contacts), then pick it here. We match people by <b>email</b> (or a phone number they chose to add). The file never leaves your device — only anonymous matches are looked up.
      </p>
      <label className="auth-submit-btn" style={{ display: 'block', textAlign: 'center', marginTop: 12, cursor: 'pointer' }}>
        {busy ? 'Working…' : '📇 Choose a .vcf file'}
        <input type="file" accept=".vcf,text/vcard,text/x-vcard" style={{ display: 'none' }} onChange={onFile} disabled={busy} />
      </label>

      {matches && (
        <div style={{ marginTop: 14 }}>
          {matches.length === 0 ? <p style={{ color: 'var(--text-secondary)' }}>Nobody new from that file is on Teenz yet.</p> : (
            <>
              {matches.map((m) => (
                <label key={m.profile.uid} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 4px' }}>
                  <input type="checkbox" checked={!!picked[m.profile.uid]} onChange={(e) => setPicked((p) => ({ ...p, [m.profile.uid]: e.target.checked }))} />
                  <span style={{ flex: 1 }}>{m.name}<small style={{ display: 'block', color: 'var(--text-muted)' }}>@{m.profile.username}</small></span>
                </label>
              ))}
              <button type="button" className="auth-submit-btn" style={{ marginTop: 8 }} disabled={busy} onClick={addSelected}>Save selected</button>
            </>
          )}
        </div>
      )}

      <button type="button" onClick={shareMine} style={{ marginTop: 16, width: '100%', padding: 12, borderRadius: 14, background: 'rgba(255,255,255,.07)', border: '1px solid var(--border)' }}>
        📤 Share my contact card (.vcf)
      </button>
    </div>
  )
}

export default ImportContacts
