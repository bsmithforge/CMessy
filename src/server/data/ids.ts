import { randomUUIDv7 } from 'node:crypto'

let time = ''
let count = 0

/** A random ID that sorts by when it was made, also among those from the same millisecond. */
export function newId(): string {
  const id = randomUUIDv7()
  const now = id.slice(0, 13)
  count = now === time ? Math.min(count + 1, 0xfff) : 0
  time = now
  // 12 of the 74 random bits count upwards instead, as the standard for these IDs allows.
  return `${now}-7${count.toString(16).padStart(3, '0')}${id.slice(18)}`
}
