import { doc, getDoc, setDoc, deleteDoc } from 'firebase/firestore'
import { db } from './firebase.js'
import { sha256Hex } from '../utils/hash.js'
import { getUserProfile } from './contactsService.js'

// People are found by EMAIL (default on, can be switched off) or, only if they choose, by a phone number.
// Only a one-way hash is stored, never the email list or the phone number itself.

const emailKey = (email) => (email || '').trim().toLowerCase()
// Phones: digits only, compared on the last 9 digits so +256 7xx, 07xx and 7xx all match
const phoneKey = (phone) => {
  const d = (phone || '').replace(/\D/g, '')
  return d.length >= 7 ? d.slice(-9) : ''
}

export const registerEmailIndex = async (uid, email) => {
  const k = emailKey(email); if (!k) return
  await setDoc(doc(db, 'emailIndex', await sha256Hex('e:' + k)), { uid })
}
export const removeEmailIndex = async (email) => {
  const k = emailKey(email); if (!k) return
  await deleteDoc(doc(db, 'emailIndex', await sha256Hex('e:' + k)))
}
export const registerPhoneIndex = async (uid, phone) => {
  const k = phoneKey(phone); if (!k) throw new Error('That phone number looks too short')
  const hash = await sha256Hex('p:' + k)
  await setDoc(doc(db, 'phoneIndex', hash), { uid })
  return hash
}
export const removePhoneIndexByHash = async (hash) => { if (hash) await deleteDoc(doc(db, 'phoneIndex', hash)) }

const uidFor = async (col, key) => {
  const snap = await getDoc(doc(db, col, await sha256Hex(key)))
  return snap.exists() ? snap.data().uid : null
}
export const lookupByEmail = async (email, selfUid) => {
  const uid = await uidFor('emailIndex', 'e:' + emailKey(email))
  if (!uid || uid === selfUid) return null
  return getUserProfile(uid)
}

/** Reads a .vcf file (what phones and PCs export) into [{ name, emails, phones }]. */
export const parseVcf = (text) => {
  const out = []
  const unfolded = text.replace(/\r?\n[ \t]/g, '')
  for (const card of unfolded.split(/BEGIN:VCARD/i).slice(1)) {
    const lines = card.split(/\r?\n/)
    const get = (re) => lines.filter((l) => re.test(l)).map((l) => l.slice(l.indexOf(':') + 1).trim()).filter(Boolean)
    const fn = get(/^FN[;:]/i)[0] || (get(/^N[;:]/i)[0] || '').split(';').filter(Boolean).reverse().join(' ')
    out.push({ name: fn || '', emails: get(/^(ITEM\d+\.)?EMAIL/i), phones: get(/^(ITEM\d+\.)?TEL/i) })
  }
  return out
}

/** Finds which people in the file are on Teenz. */
export const matchVcf = async (entries, selfUid) => {
  const found = new Map()
  const jobs = []
  for (const e of entries.slice(0, 1500)) {
    for (const em of e.emails) jobs.push(uidFor('emailIndex', 'e:' + emailKey(em)).then((uid) => uid && uid !== selfUid && !found.has(uid) && found.set(uid, e.name)))
    for (const ph of e.phones) { const k = phoneKey(ph); if (k) jobs.push(uidFor('phoneIndex', 'p:' + k).then((uid) => uid && uid !== selfUid && !found.has(uid) && found.set(uid, e.name))) }
  }
  for (let i = 0; i < jobs.length; i += 40) await Promise.allSettled(jobs.slice(i, i + 40))
  const profiles = await Promise.all([...found.keys()].map((uid) => getUserProfile(uid)))
  return profiles.filter(Boolean).map((p) => ({ profile: p, name: found.get(p.uid) || p.username }))
}

/** Makes a contact card of me so I can share it (phone to PC, or to a friend). */
export const buildMyVcf = ({ username, email, includeEmail }) => [
  'BEGIN:VCARD', 'VERSION:3.0', `FN:${username}`, includeEmail && email ? `EMAIL:${email}` : null,
  `NOTE:Find me on Teenz Chat as ${username}`, 'END:VCARD',
].filter(Boolean).join('\r\n')
