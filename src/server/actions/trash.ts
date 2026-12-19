// The trash: putting entries in, bringing them back, and deleting them for good.

import { daysInTrash } from '../../shared/entries.ts'
import { Refused } from '../../shared/errors.ts'
import { needs, type Person } from '../access.ts'
import { type Action, record } from '../data/activity.ts'
import { type Database, save } from '../data/database.ts'
import { deleteEntry, forget, setTrashed, trashedBefore } from '../data/entries.ts'
import { clearPlans } from '../data/sending.ts'
import type { Storage } from '../data/storage.ts'
import type { JobKind } from '../jobs.ts'
import type { Tools } from '../tools.ts'
import { type Asked, changed, markerOf, openEntry } from './entries.ts'
import { removeUnused } from './files.ts'

/** What someone has in front of them, when they change several at once. */
export interface Seen {
  marker?: string | undefined
  language?: Asked
}

/** Runs one change to an entry that has to be in the trash, or has to be out of it. */
async function change(
  db: Database,
  person: Person,
  id: string,
  { action, trashed, marker, language }: Seen & { action: Action; trashed: boolean },
  work: (db: Database) => Promise<void>,
) {
  await save(db, async db => {
    const { entry } = await openEntry(db, person, id, 'edit', language)
    if (marker !== undefined && marker !== markerOf(entry)) throw changed()
    if (Boolean(entry.trashed) !== trashed)
      throw new Refused(
        trashed
          ? { code: 'not_in_trash', message: 'This has to be in the trash first.' }
          : { code: 'in_trash', message: 'This is already in the trash.' },
      )
    await work(db)
    await record(db, { action, brand: person.brand.id, user: person.id, subject: id, details: { type: entry.type } })
  })
}

export const trash = ({ db }: Tools, person: Person, id: string, seen: Seen = {}) =>
  change(db, person, id, { ...seen, action: 'entry_trashed', trashed: false }, db =>
    setTrashed(db, person.brand.id, id, new Date().toISOString()),
  )

/** What was planned is cleared, so that nothing goes out by surprise. */
export const restore = ({ db }: Tools, person: Person, id: string, seen: Seen = {}) =>
  change(db, person, id, { ...seen, action: 'entry_restored', trashed: true }, async db => {
    await setTrashed(db, person.brand.id, id, null)
    await clearPlans(db, id)
  })

export async function deleteForGood({ db, files }: Tools, person: Person, id: string) {
  needs(person, 'purge')
  await change(db, person, id, { action: 'entry_deleted', trashed: true }, db => deleteEntry(db, person.brand.id, id))
  await removeUnused(db, files)
  await forget(db)
}

/** Deletes what has been in the trash for long enough. */
export const emptyTrash = (files: Storage): JobKind => ({
  every: 60 * 60 * 1000,
  async run(db) {
    const moment = new Date(Date.now() - daysInTrash * 24 * 60 * 60 * 1000).toISOString()
    for (;;) {
      const found = await trashedBefore(db, moment, 100)
      if (!found.length) return
      await save(db, async db => {
        for (const { id, brand } of found) {
          await deleteEntry(db, brand, id)
          await record(db, { action: 'entry_deleted', brand, subject: id })
        }
      })
      await removeUnused(db, files)
      await forget(db)
    }
  },
})
