import { flushSync } from 'react-dom'

/**
 * Makes a change and moves the keyboard to what it added, before the next key arrives. Waiting even one frame
 * would send the first letters typed after it somewhere else.
 */
export function goTo(change: () => void, find: () => HTMLElement | null | undefined) {
  flushSync(change)
  // Once the click is over, because an item of a menu takes the focus when it is pressed.
  queueMicrotask(() => find()?.focus())
}
