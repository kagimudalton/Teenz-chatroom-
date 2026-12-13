import { doc, updateDoc } from 'firebase/firestore'
import { db } from '../../services/firebase.js'
import { decodePlan, icsFor } from '../../utils/plan.js'
import toast from 'react-hot-toast'

/** A "Plan it" card: tap the options that work for you, the favourite rises to the top, the maker locks one in. */
const PlanCard = ({ msg, text, collectionPath, myUid, isMine, onCounter }) => {
  const plan = decodePlan(text)
  if (!plan) return <p className="msg-text">{text}</p>
  const id = msg.messageId || msg.id
  const votes = msg.planVotes || {}
  const mine = votes[myUid] || []
  const counts = plan.o.map((_, i) => Object.values(votes).filter((v) => Array.isArray(v) && v.includes(i)).length)
  const best = Math.max(0, ...counts)
  const locked = Number.isInteger(msg.planLocked) ? msg.planLocked : null

  const write = (data) => updateDoc(doc(db, ...collectionPath.split('/'), id), data).catch(() => toast.error('Could not save your tap. Check your connection.'))
  const toggle = (i) => { if (locked !== null) return; write({ [`planVotes.${myUid}`]: mine.includes(i) ? mine.filter((x) => x !== i) : [...mine, i] }) }
  const lock = (i) => write({ planLocked: i })
  const addCalendar = (o) => {
    const blob = new Blob([icsFor(plan.q, o.at)], { type: 'text/calendar' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob); a.download = 'plan.ics'; a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 4000)
  }

  return (
    <div className="plan-card">
      <div className="plan-q">📅 {plan.q}</div>
      {plan.o.map((o, i) => {
        const pct = best ? Math.round((counts[i] / best) * 100) : 0
        const win = locked === i
        return (
          <button key={i} type="button" className={`plan-opt ${mine.includes(i) ? 'mine' : ''} ${win ? 'win' : ''}`} onClick={() => toggle(i)} disabled={locked !== null && !win}>
            <span className="plan-bar" style={{ width: `${pct}%` }} />
            <span className="plan-label">{win ? '🎉 ' : mine.includes(i) ? '✓ ' : ''}{o.t}</span>
            <span className="plan-count">{counts[i]}</span>
          </button>
        )
      })}
      {locked === null && best > 0 && (
        <button type="button" className="plan-lock" onClick={() => lock(counts.indexOf(best))}>🔒 Lock in the favourite (anyone can)</button>
      )}
      {locked !== null && plan.o[locked]?.at && (
        <button type="button" className="plan-lock" onClick={() => addCalendar(plan.o[locked])}>📆 Add to my calendar</button>
      )}
      {locked === null && !isMine && onCounter && (
        <button type="button" className="plan-lock" onClick={() => onCounter(plan)}>💡 Suggest my own times / options</button>
      )}
      {locked === null && <div className="plan-hint">Tap every option that works for you</div>}
    </div>
  )
}
export default PlanCard
