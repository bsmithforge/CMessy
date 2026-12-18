// What someone wrote while somebody else changed the same, and then gave up for what the other wrote.

import { createHash } from 'node:crypto'
import { same } from '../../shared/same.ts'
import type { Person } from '../access.ts'
import type { Database } from '../data/database.ts'
import type { StoredEntry } from '../data/entries.ts'
import { addRevision, contentOf, holdEntry, lastRevision } from '../data/history.ts'
import { type InLanguage, inMain, mainLanguage } from '../data/languages.ts'
import type { StoredType } from '../data/types.ts'
import { checkValues, type ValuesInput } from './entry-check.ts'

export interface Aside extends ValuesInput {
  id: string
}

/** Keeps it in the history. What couldn't have been saved anyway is left out, and nothing is refused because of it. */
export async function putAside(
  db: Database,
  person: Person,
  type: StoredType,
  entry: StoredEntry,
  asides: Aside[],
  language: InLanguage = inMain,
) {
  if (!asides.length) return
  await holdEntry(db, entry.id)
  // In another language, its own fields go into its history, and what all languages share into the first one's.
  const sides = [...new Set([language.key, mainLanguage])]
  const numbers = new Map<string, number>()
  for (const side of sides) numbers.set(side, (await lastRevision(db, entry.id, side))?.number ?? 0)
  const isIn = (side: string, field: string) =>
    side === language.key
      ? language.key === mainLanguage || language.varies.includes(field)
      : !language.varies.includes(field)
  for (const { id, ...input } of asides) {
    const { change, problems } = await checkValues(db, person, type, input, entry, language)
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
    for (const side of sides) {
      const part = {
        values: Object.fromEntries(Object.entries(before.values).filter(([field]) => isIn(side, field))),
        extra: side === mainLanguage ? before.extra : [],
      }
      if (!Object.keys(part.values).length && !part.extra.length) continue
      const files = Object.fromEntries(
        Object.entries(change.files).filter(([field]) => sent.includes(field) && isIn(side, field)),
      )
      const number = numbers.get(side)! + 1
      numbers.set(side, number)
      const about = { entry: entry.id, language: side, number, kind: 'aside', by: person.id } as const
      await addRevision(db, person.brand.id, { ...about, id: side === sides[0] ? id : alsoId(id), before: part, files })
    }
  }
}

/** For what all languages share, made from the ID that was sent, so that sending the same again still adds nothing. */
function alsoId(id: string) {
  const hex = createHash('sha256').update(id).digest('hex')
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20, 32)].join('-')
}
