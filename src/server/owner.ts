// A container starts as root, so that it can use whatever folder it was given.
// The app then carries on as an ordinary user. RUN_AS, that user's number, is only set inside the container.

import { lchownSync, lstatSync, mkdirSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const appUser = () => (process.getuid?.() === 0 && Number(process.env.RUN_AS)) || undefined

/** Makes sure the app's own user can use the data folder, then becomes that user for good. */
export function giveUpRoot(folder: string) {
  const id = appUser()
  if (!id) return
  mkdirSync(folder, { recursive: true })
  if (lstatSync(folder).uid !== id) takeOver(folder)
  process.setgroups!([id])
  process.setgid!(id)
  process.setuid!(id)
}

/** Gives everything in the folder to the app's own user. */
export function takeOver(path: string) {
  const id = appUser()
  if (!id) return
  const found = lstatSync(path)
  if (found.uid !== id) lchownSync(path, id, id)
  if (found.isDirectory()) for (const name of readdirSync(path)) takeOver(join(path, name))
}
