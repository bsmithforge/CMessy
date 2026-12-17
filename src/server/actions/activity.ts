// Who did what. Everyone can ask, and gets what is about things they can see.

import { can } from '../../shared/access.ts'
import { type ActivityItem, type Subject, subjects, told } from '../../shared/activity.ts'
import { levelFor, type Person } from '../access.ts'
import { readActivity } from '../data/activity.ts'
import { nameEntries } from '../data/entries.ts'
import { removeOld } from '../data/old.ts'
import type { JobKind } from '../jobs.ts'
import type { Tools } from '../tools.ts'
import type { Page } from './page.ts'

export async function activityOf(
  { db }: Tools,
  person: Person,
  { about, by, ...page }: Page & { about?: Subject | undefined; by?: string | undefined },
): Promise<ActivityItem[]> {
  const on = (...levels: string[]) =>
    person.types.map(each => each.id).filter(each => levels.includes(levelFor(person, each)))
  const seen = on('view', 'edit')
  const rows = await readActivity(db, person.brand.id, {
    ...{ ...page, by, seen, edited: on('edit') },
    actions: (about ? [about] : subjects).flatMap((each): readonly string[] => told[each]),
    // What is gone can't say whether it was hidden.
    everything: seen.length === person.types.length,
    people: can(person.access, 'people'),
    settings: can(person.access, 'settings'),
  })
  const entries = await nameEntries(
    db,
    person.brand.id,
    rows.flatMap(each => each.entry ?? []),
  )
  return rows.map(({ entry: id, type, ...row }) => {
    const entry = entries.find(each => each.id === id)
    return { ...row, ...(entry ? { entry } : {}), ...(type && seen.includes(type) ? { type } : {}) }
  })
}

export const clearOut: JobKind = { every: 24 * 60 * 60 * 1000, run: removeOld }
