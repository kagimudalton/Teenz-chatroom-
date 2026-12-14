// "Plan it" cards travel as an ordinary encrypted text message, so the options stay private.
// Only the votes (which option number each person tapped) are stored beside the message.
export const PLAN_PREFIX = '⁣PLAN⁣'
export const encodePlan = (plan) => PLAN_PREFIX + JSON.stringify({ q: String(plan.q).slice(0, 120), o: plan.o.slice(0, 6).map((x) => ({ t: String(x.t).slice(0, 60), at: x.at || null })) })
export const isPlan = (text) => typeof text === 'string' && text.startsWith(PLAN_PREFIX)
export const decodePlan = (text) => { try { const p = JSON.parse(text.slice(PLAN_PREFIX.length)); return Array.isArray(p.o) ? p : null } catch { return null } }
import { isWalk, walkPreview } from './walk.js'
export const previewText = (text) => { if (isWalk(text)) return walkPreview(text); if (!isPlan(text)) return text; const p = decodePlan(text); return `📅 Plan: ${p?.q || ''}` }
export const icsFor = (title, at) => {
  const f = (ms) => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Teenz//EN', 'BEGIN:VEVENT', `UID:${at}@teenz`, `DTSTAMP:${f(Date.now())}`, `DTSTART:${f(at)}`, `DTEND:${f(at + 3600000)}`, `SUMMARY:${String(title).replace(/[\n,;]/g, ' ')}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n')
}
