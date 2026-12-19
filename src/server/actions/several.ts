// Doing the same to several entries at once. Each is saved on its own, so one that can't change doesn't
// hold back the others, and the answer says which ones didn't and why.

import type { Outcome } from '../../shared/entries.ts'
import { type Problem, Refused } from '../../shared/errors.ts'
import { same } from '../../shared/same.ts'
import type { Person } from '../access.ts'
import { save } from '../data/database.ts'
import type { Tools } from '../tools.ts'
import { type Asked, type ChangeInput, changeOne } from './entries.ts'
import { markSent, type SendInput } from './sends.ts'
import { restore, trash } from './trash.ts'

/** The entries someone chose, as they saw them. */
export type Chosen = { id: string; marker: string }[]

async function eachOf<T>(items: T[], idOf: (item: T) => string, work: (item: T) => Promise<unknown>) {
  const outcome: Outcome = { done: [], failed: [] }
  for (const item of items) {
    try {
      await work(item)
      outcome.done.push(idOf(item))
    } catch (error) {
      if (!(error instanceof Refused)) throw error
      outcome.failed.push({ id: idOf(item), problems: error.problems })
    }
  }
  // When none could change, all for the same reason, that is the answer, as it would be for one alone.
  const [first, ...rest] = outcome.failed
  if (!outcome.done.length && first && rest.every(each => same(each.problems, first.problems)))
    throw new Refused(...(first.problems as [Problem]))
  return outcome
}

export const changeSeveral = (
  { db }: Tools,
  person: Person,
  { entries, ...change }: Omit<ChangeInput, 'marker' | 'asides' | 'extra' | 'key'> & { entries: Chosen },
) =>
  eachOf(
    entries,
    each => each.id,
    ({ id, marker }) => save(db, db => changeOne(db, person, id, { ...change, marker, extra: [] })),
  )

export const trashSeveral = (
  tools: Tools,
  person: Person,
  { entries, language }: { entries: Chosen; language?: Asked },
) =>
  eachOf(
    entries,
    each => each.id,
    ({ id, marker }) => trash(tools, person, id, { marker, language }),
  )

export const restoreSeveral = (
  tools: Tools,
  person: Person,
  { entries, language }: { entries: { id: string; marker?: string | undefined }[]; language?: Asked },
) =>
  eachOf(
    entries,
    each => each.id,
    ({ id, marker }) => restore(tools, person, id, { marker, language }),
  )

/** One cell of each entry, all in the same language and channel. */
export const markSeveralSent = (
  tools: Tools,
  person: Person,
  {
    cells,
    language,
    channel,
    ...input
  }: Omit<SendInput, 'marker' | 'link'> & {
    language: string
    channel: string
    cells: { entry: string; marker: number }[]
  },
) =>
  eachOf(
    cells,
    each => each.entry,
    ({ entry, marker }) => markSent(tools, person, entry, language, channel, { ...input, marker }),
  )
