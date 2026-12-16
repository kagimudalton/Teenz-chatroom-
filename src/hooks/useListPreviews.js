import { useEffect, useState } from 'react'
import { previewFor, cachedPreview } from '../services/listPreview.js'

/** Unlocks the newest message of every chat for the list. Returns a function: (row) => text or undefined while it is still opening. */
export const useListPreviews = (rows, uid) => {
  const [, setTick] = useState(0)
  useEffect(() => {
    let alive = true
    const todo = rows.filter((r) => r.lm?.enc && r.lm.type === 'text' && cachedPreview(r) === undefined)
    if (!todo.length || !uid) return undefined
    Promise.all(todo.map((r) => previewFor(r, uid))).then(() => { if (alive) setTick((n) => n + 1) })
    return () => { alive = false }
  }, [rows, uid])
  return (r) => cachedPreview(r)
}
