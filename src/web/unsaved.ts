// Knows whether anything on screen hasn't been saved yet, so that it never disappears unnoticed.

import { useBlocker } from '@tanstack/react-router'
import { useEffect, useRef } from 'react'

type MayLeave = () => boolean | Promise<boolean>
const holding = new Set<MayLeave>()
export const hasUnsaved = () => holding.size > 0

/** Before signing out. Saves or asks, and then lets go of whatever is left. */
export async function letGo() {
  for (const mayLeave of holding) if (!(await mayLeave())) return false
  holding.clear()
  return true
}

/** Asks before leaving while something isn't saved. "mayLeave" can save it first, or ask the person. */
export function useUnsaved(unsaved: boolean, mayLeave: MayLeave) {
  const latest = useRef(mayLeave)
  useEffect(() => {
    latest.current = mayLeave
  })
  useEffect(() => {
    if (!unsaved) return
    const mine = () => latest.current()
    holding.add(mine)
    return () => {
      holding.delete(mine)
    }
  }, [unsaved])
  useBlocker({
    shouldBlockFn: async () => unsaved && !(await mayLeave()),
    enableBeforeUnload: unsaved,
  })
}
