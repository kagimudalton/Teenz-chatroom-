// Vercel serverless function: "Lyra" – a friendly helper inside the app.
// Uses FREE AI providers. Set GROQ_API_KEY and/or GEMINI_API_KEY in Vercel (Settings > Environment Variables).
// Groq is tried first, Gemini is the backup. Optional: GROQ_MODEL, GEMINI_MODEL, AI_DAILY_LIMIT (per person).
// Messages are NOT stored on the server. Only a per-day counter is kept so nobody can run up the bill.
import { createRequire } from 'module'

let _admin
const load = () => {
  if (_admin) return _admin
  const require = createRequire(import.meta.url)
  const { initializeApp, getApps, cert } = require('firebase-admin/app')
  const { getAuth } = require('firebase-admin/auth')
  const { getFirestore, FieldValue } = require('firebase-admin/firestore')
  _admin = { getApps, initializeApp, cert, auth: () => getAuth(), db: () => getFirestore(), FieldValue }
  return _admin
}

const ensureInit = () => {
  const a = load()
  if (!process.env.FIREBASE_SERVICE_ACCOUNT) throw new Error('FIREBASE_SERVICE_ACCOUNT is not set in Vercel.')
  if (!a.getApps().length) {
    let key = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)
    if (key && key.serviceAccount) key = key.serviceAccount
    if (key.private_key && key.private_key.includes('\\n')) key.private_key = key.private_key.replace(/\\n/g, '\n')
    a.initializeApp({ credential: a.cert(key) })
  }
  return a
}

const cors = (res) => {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
}

const SYSTEM = `You are Lyra, a friendly AI helper inside the Amiko chat app, which is used mostly by teenagers and young adults.
- Be warm, upbeat and brief (usually 1-4 short sentences). Use plain words. A little emoji is fine.
- Help with: replying to messages and what to say, ideas for plans and hangouts, homework explanations, translating, fun facts, games and jokes, and how to use Amiko.
- Be honest that you are an AI. Never pretend to be a real person or one of the user's contacts.
- Never ask for or store personal details such as address, school, passwords or phone numbers, and tell users not to share them with strangers.
- No sexual content, no help with bullying, hacking, weapons, drugs or anything dangerous. Say no kindly and offer something better.
- If someone sounds unsafe, in crisis, or talks about hurting themselves or others, respond with care, encourage them to talk to a trusted adult or local emergency services right now, and do not give harmful details.
- Don't give medical, legal or money advice as if you were a professional; point to a trusted adult or professional for serious matters.`

const MODES = {
  chill: 'Mode: casual friend. Relaxed, playful, short.',
  study: 'Mode: study buddy. Explain step by step in simple words, give a tiny example, then check understanding with one short question. Never just hand over answers to graded work; teach.',
  reply: 'Mode: reply helper. When the user shares a message they received, give exactly 3 short reply options labelled Friendly, Funny and Straight to the point. Keep each under 25 words and sound like a real teen texting, not a robot.',
  plan: 'Mode: planner. Turn the user\'s idea into a short, practical plan with times or steps. Keep it safe and realistic for young people; suggest daytime, public places and telling a trusted adult for meetups.',
}
const TONES = {
  fix: 'Fix spelling and grammar only. Keep the same words and tone.',
  friendly: 'Make it warmer and friendlier.',
  short: 'Make it shorter and clearer.',
  funny: 'Make it funnier with light, kind humour.',
  casual: 'Make it more casual and relaxed, like texting a friend.',
}

// Providers retire models now and then. If one is refused as "not found", ask the provider what it offers and pick a good chat model.
const chosen = {}
const SKIP = /whisper|guard|tts|playai|embed|image|imagen|veo|live|audio|robot|computer|aqa|gemma|distil|vision|transcribe|moderation|safeguard/i
const PREFER = {
  groq: [/llama-3\.3-70b/i, /gpt-oss-120b/i, /llama.*70b/i, /gpt-oss-20b/i, /llama.*(8b|instant)/i, /./],
  gemini: [/flash-lite/i, /flash/i, /pro/i, /./],
}
const findModel = async (p) => {
  try {
    const r = await fetch(p.models, { headers: { authorization: `Bearer ${p.key}` } })
    if (!r.ok) return null
    const j = await r.json()
    const ids = (j?.data || []).map((m) => String(m.id || '').replace(/^models\//, '')).filter((id) => id && !SKIP.test(id))
    const stable = ids.filter((id) => !/preview|exp/i.test(id))
    for (const pool of [stable, ids]) for (const re of PREFER[p.name]) { const hit = pool.find((id) => re.test(id)); if (hit) return hit }
  } catch { /* ignore */ }
  return null
}

export default async function handler(req, res) {
  cors(res)
  if (req.method === 'OPTIONS') return res.status(204).end()
  if (req.method === 'GET') return res.json({ ok: true, configured: !!(process.env.GROQ_API_KEY || process.env.GEMINI_API_KEY) })
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' })
  try {
    const providers = [
      process.env.GROQ_API_KEY && { name: 'groq', url: 'https://api.groq.com/openai/v1/chat/completions', models: 'https://api.groq.com/openai/v1/models', key: process.env.GROQ_API_KEY, model: process.env.GROQ_MODEL || chosen.groq || 'llama-3.3-70b-versatile' },
      process.env.GEMINI_API_KEY && { name: 'gemini', url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', models: 'https://generativelanguage.googleapis.com/v1beta/openai/models', key: process.env.GEMINI_API_KEY, model: process.env.GEMINI_MODEL || chosen.gemini || 'gemini-3.5-flash-lite' },
    ].filter(Boolean)
    if (!providers.length) return res.status(503).json({ error: 'not_configured' })
    const a = ensureInit()
    const idToken = (req.headers.authorization || '').replace('Bearer ', '')
    const { uid } = await a.auth().verifyIdToken(idToken)
    const b = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {})
    const isRewrite = b.task === 'rewrite'
    const msgsIn = isRewrite ? [{ role: 'user', content: String(b.text || '').slice(0, 1200) }] : b.messages
    const msgs = (Array.isArray(msgsIn) ? msgsIn : []).slice(-12)
      .map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content || '').slice(0, 1500) }))
      .filter((m) => m.content.trim())
    if (!msgs.length || msgs[msgs.length - 1].role !== 'user') return res.status(400).json({ error: 'Send a message first' })

    const limit = Math.max(5, Number(process.env.AI_DAILY_LIMIT) || 30)
    const day = new Date().toISOString().slice(0, 10)
    const ref = a.db().doc(`aiUsage/${uid}_${day}`)
    const snap = await ref.get()
    const used = snap.exists ? (snap.data().count || 0) : 0
    if (used >= limit) return res.status(429).json({ error: 'limit', limit })

    const nm = String(b.name || '').replace(/[^\p{L}\p{N} _-]/gu, '').slice(0, 24).trim()
    const system = isRewrite
      ? `You rewrite text messages. ${TONES[b.tone] || TONES.fix} Keep the meaning and the language of the original. Reply with ONLY the rewritten message, no quotes, no explanation.`
      : `${SYSTEM}\n${MODES[b.mode] || MODES.chill}${nm ? `\nThe user's name is ${nm}; use it only now and then.` : ''}\nAnswer in the language the user writes in.`
    let reply = '', lastStatus = 0
    const errs = []
    for (const p of providers) {
      try {
        const r = await fetch(p.url, {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: `Bearer ${p.key}` },
          body: JSON.stringify({ model: p.model, max_tokens: isRewrite ? 300 : 500, temperature: isRewrite ? 0.6 : 0.7, messages: [{ role: 'system', content: system }, ...msgs] }),
        })
        lastStatus = r.status
        if (r.status === 404 && !p.retried) {
          // the model was retired: find one that works and try once more
          p.retried = true
          const m = await findModel(p)
          if (m && m !== p.model) {
            chosen[p.name] = m
            const r2 = await fetch(p.url, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${p.key}` }, body: JSON.stringify({ model: m, max_tokens: isRewrite ? 300 : 500, temperature: isRewrite ? 0.6 : 0.7, messages: [{ role: 'system', content: system }, ...msgs] }) })
            lastStatus = r2.status
            if (r2.ok) {
              const d2 = await r2.json().catch(() => ({}))
              reply = String(d2?.choices?.[0]?.message?.content || '').trim()
              if (reply) break
            } else { errs.push(`${p.name} ${m} ${r2.status}`); continue }
          }
        }
        if (!r.ok) {
          let why = ''
          try { const j = await r.json(); why = String(j?.error?.message || j?.[0]?.error?.message || '').slice(0, 140) } catch { /* ignore */ }
          errs.push(`${p.name} ${r.status}${why ? ': ' + why : ''}`)
          continue
        }
        const data = await r.json().catch(() => ({}))
        reply = String(data?.choices?.[0]?.message?.content || '').trim()
        if (reply) break
      } catch (e) { errs.push(`${p.name}: ${String(e?.message || e).slice(0, 80)}`) }
    }
    if (!reply) return res.status(lastStatus === 429 ? 429 : 502).json({ error: lastStatus === 429 ? 'busy' : 'AI service is not answering right now', detail: errs.join(' | ') })
    await ref.set({ count: used + 1, uid, day, updatedAt: a.FieldValue.serverTimestamp() }, { merge: true })
    return res.json({ reply: reply || '…', left: Math.max(0, limit - used - 1) })
  } catch (e) {
    return res.status(500).json({ error: e.message || 'Something went wrong' })
  }
}
