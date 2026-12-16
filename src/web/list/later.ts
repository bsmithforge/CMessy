import { useEffect, useRef } from 'react'

/** Waits with some work until nothing new came for a moment, such as while someone types. */
export function useLater<T>(work: (value: T) => void, wait = 300) {
  const latest = useRef(work)
  latest.current = work
  const waiting = useRef<{ timer: number; value: T }>(undefined)
  const run = useRef(() => {
    const value = waiting.current
    waiting.current = undefined
    if (!value) return
    clearTimeout(value.timer)
    latest.current(value.value)
  })
  useEffect(() => run.current, [])
  return {
    later(value: T) {
      clearTimeout(waiting.current?.timer)
      waiting.current = { value, timer: window.setTimeout(run.current, wait) }
    },
    /** Does it at once, if something is waiting. */
    now: run.current,
    /** Forgets what is waiting, because something else has taken its place. */
    forget() {
      clearTimeout(waiting.current?.timer)
      waiting.current = undefined
    },
  }
}
