// What someone wrote while somebody else changed the same, and then gave up for what the other wrote.

import { same } from '../../shared/same.ts'
import type { Person } from '../access.ts'
import type { Database } from '../data/database.ts'
import type { StoredEntry } from '../data/entries.ts'
import { addRevision, contentOf, holdEntry, lastRevision } from '../data/history.ts'
import type { StoredType } from '../data/types.ts'
import { checkValues, type ValuesInput } from './entry-check.ts'

export interface Aside extends ValuesInput {
  id: string
}

/** Keeps it in the history. What couldn't have been saved anyway is left out, and nothing is refused because of it. */
export async function putAside(db: Database, person: Person, type: StoredType, entry: StoredEntry, asides: Aside[]) {
  if (!asides.length) return
  await holdEntry(db, entry.id)
  let number = (await lastRevision(db, entry.id))?.number ?? 0
  for (const { id, ...input } of asides) {
    const { change, problems } = await checkValues(db, person, type, input, entry)
    const isFine = (at: string) => !problems.some(({ field = '' }) => field === at || field.startsWith(`${at}.`))
    const sent = [
      ...Object.keys(input.values)
        .filter(name => isFine(`values.${name}`))
        .map(name => type.fields.find(each => each.id === name || each.key === name)?.id),
      ...input.extra.filter((each, i) => !each.remove && isFine(`extra.${i}`)).map(each => each.id),
    ]
    const now = contentOf(entry, type.fields)
    const { values, extra } = contentOf(change, type.fields)
    const before = {
      values: Object.fromEntries(
        Object.entries(values).filter(([field, value]) => sent.includes(field) && !same(value, now.values[field])),
      ),
      extra: extra.filter(
        each =>
          sent.includes(each.id) &&
          !same(
            each,
            now.extra.find(one => one.id === each.id),
          ),
      ),
    }
    if (!Object.keys(before.values).length && !before.extra.length) continue
    const files = Object.fromEntries(Object.entries(change.files).filter(([field]) => sent.includes(field)))
    const about = { id, entry: entry.id, number: ++number, kind: 'aside', by: person.id } as const
    await addRevision(db, person.brand.id, { ...about, before, files })
  }
}
