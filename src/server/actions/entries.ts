// Reading and writing entries.

import { atLeast, type Level } from '../../shared/access.ts'
import {
  type Entry,
  type EntrySummary,
  type LinkBack,
  type Linked,
  sessionMinutes,
  type Values,
} from '../../shared/entries.ts'
import { type Problem, Refused } from '../../shared/errors.ts'
import { startValue } from '../../shared/fields/start.ts'
import { freeKey, isEntryKey, makeKey } from '../../shared/keys.ts'
import { levelFor, notFound, type Person } from '../access.ts'
import { record } from '../data/activity.ts'
import { save } from '../data/database.ts'
import {
  addEntry,
  changeEntry,
  findEntry,
  findOnce,
  linksTo,
  listEntries,
  nameEntries,
  type StoredEntry,
  searchTitles,
  similarKeys,
  type Writing,
} from '../data/entries.ts'
import { listTypes, type StoredType } from '../data/types.ts'
import type { Tools } from '../tools.ts'
import { checkValues, type ValuesInput } from './entry-check.ts'
import { findType } from './types.ts'

type Db = Tools['db']

export interface EntryInput extends ValuesInput {
  key?: string | undefined
}

export async function entriesOf(
  { db }: Tools,
  person: Person,
  { type: id, trashed, after, limit }: { type: string; trashed: boolean; after: string; limit: number },
): Promise<EntrySummary[]> {
  const type = await findType(db, person, id, trashed ? 'edit' : 'view')
  const entries = await listEntries(db, person.brand.id, { type: id, trashed, after, limit })
  const targets = await nameEntries(db, person.brand.id, [...new Set(entries.flatMap(each => linksIn(type, each)))])
  return entries.map(each => summarize(person, type, each, targets))
}

export async function oneEntry({ db }: Pick<Tools, 'db'>, person: Person, id: string): Promise<Entry> {
  const { entry, type } = await openEntry(db, person, id, 'view')
  const ids = [...linksIn(type, entry), ...entry.extra.flatMap(each => entry.links[each.id] ?? [])]
  const targets = await nameEntries(db, person.brand.id, [...new Set(ids)])
  const summary = summarize(person, type, entry, targets)
  const extra = entry.extra.map(each => {
    const value = each.kind === 'link' ? linkValue(entry.links[each.id], summary.linked) : each.value
    return value === undefined ? each : { ...each, value }
  })
  return { ...summary, extra }
}

/**
 * Finds an entry this person can see. What is in the trash is only for those who can bring it back.
 * Anyone else gets the same answer as for an entry that doesn't exist.
 */
export async function openEntry(db: Db, person: Person, id: string, needed: Level) {
  const entry = await findEntry(db, person.brand.id, id)
  const level = entry ? levelFor(person, entry.type) : 'none'
  if (!entry || level === 'none' || (entry.trashed && level !== 'edit')) throw notFound()
  if (!atLeast(level, needed))
    throw new Refused({ code: 'not_allowed', message: 'You can look at this, but not change it.' })
  const [type] = await listTypes(db, person.brand.id, entry.type)
  return { entry, type: type! }
}

const linksIn = ({ fields }: StoredType, { links }: StoredEntry) =>
  fields.filter(each => !each.hidden).flatMap(each => links[each.id] ?? [])
const markerOf = ({ markers }: StoredEntry) => markers.join('-')

/** An entry as this person may see it. The targets are what it links to, and maybe what others link to. */
function summarize(person: Person, type: StoredType, entry: StoredEntry, targets: Linked[]): EntrySummary {
  const ids = new Set([...linksIn(type, entry), ...entry.extra.flatMap(each => entry.links[each.id] ?? [])])
  const seen = targets.filter(each => ids.has(each.id) && levelFor(person, each.type) !== 'none')
  const values: Values = {}
  for (const { id, key, kind, hidden } of type.fields) {
    const value =
      kind === 'link' ? linkValue(entry.links[id], seen) : (entry.shared[id] ?? entry.own[id] ?? entry.texts[id])
    if (!hidden && value !== undefined) values[key] = value
  }
  return {
    id: entry.id,
    type: entry.type,
    key: entry.key,
    title: entry.title,
    values,
    linked: seen,
    marker: markerOf(entry),
    added: entry.added,
    changed: entry.changed,
    ...(entry.trashed ? { trashed: entry.trashed } : {}),
  }
}

/** The entries a field links to. Those this person can't see are mentioned together, as "other". */
function linkValue(ids: string[] = [], seen: Linked[]) {
  const shown = ids.map(id => (seen.some(each => each.id === id) ? id : 'other'))
  return shown.length ? [...new Set(shown)] : undefined
}

const refuse = (problems: Problem[]) => {
  if (problems.length) throw new Refused(...(problems as [Problem]))
}

export async function makeEntry(
  { db }: Tools,
  person: Person,
  { type: id, once, ...input }: EntryInput & { type: string; once?: string | undefined },
): Promise<Entry> {
  return save(db, async db => {
    const type = await findType(db, person, id, 'edit')
    // The answer to an earlier try may have been lost on its way.
    const earlier = once && (await findOnce(db, person.brand.id, once, person.id))
    if (earlier) return oneEntry({ db }, person, earlier)

    const sent = new Set(Object.keys(input.values))
    const starts = type.fields
      .filter(each => !each.hidden && !sent.has(each.id) && !sent.has(each.key))
      .map(each => [each.id, startValue(each, person.brand.timeZone)])
      .filter(([, value]) => value !== undefined)
    const values = { ...Object.fromEntries(starts), ...input.values }
    const { change, problems } = await checkValues(db, person, type, { ...input, values }, undefined)
    const key = await chooseKey(db, type, input.key, titleOf(type, change), undefined, problems)
    refuse(problems)
    const writing = { ...change, key, keyFollows: input.key === undefined }
    const made = await addEntry(db, person.brand.id, id, writing, { by: person.id, once })
    const about = { brand: person.brand.id, user: person.id, subject: made, details: { type: id } }
    await record(db, { action: 'entry_added', ...about })
    return oneEntry({ db }, person, made)
  })
}

export async function editEntry(
  { db }: Tools,
  person: Person,
  id: string,
  { marker, ...input }: EntryInput & { marker: string },
): Promise<Entry> {
  return save(db, async db => {
    const { entry, type } = await openEntry(db, person, id, 'edit')
    if (entry.trashed) throw new Refused({ code: 'in_trash', message: 'This is in the trash. Restore it first.' })
    const changed = new Refused({ code: 'changed', message: 'This has changed since you opened it.' })
    if (marker !== markerOf(entry)) throw changed

    const { change, problems } = await checkValues(db, person, type, input, entry)
    const idle = Date.now() - Date.parse(entry.changed.at) > sessionMinutes * 60_000
    const newSession = idle || entry.changed.by.id !== person.id
    const follows = entry.keyFollows && !newSession && input.key === undefined
    const title = titleOf(type, change)
    const renamed = follows && title !== entry.title
    const key =
      renamed || input.key !== undefined ? await chooseKey(db, type, input.key, title, entry, problems) : entry.key
    refuse(problems)

    const writing: Writing = { ...change, key, keyFollows: follows }
    const raises = {
      shared:
        !same([writing.key, writing.shared, writing.extra], [entry.key, entry.shared, entry.extra]) ||
        Object.entries(writing.links).some(([field, ids]) => !same(ids, entry.links[field] ?? [])),
      own:
        !same(writing.own, entry.own) ||
        Object.entries(writing.texts).some(([field, text]) => text !== (entry.texts[field] ?? '')),
    }
    if (raises.shared || raises.own) {
      const saved = await changeEntry(db, person.brand.id, entry, writing, { by: person.id, raises })
      if (!saved) throw changed
      // Writing is saved every few seconds, so it is only recorded once for each session.
      const about = { brand: person.brand.id, user: person.id, subject: id, details: { type: type.id } }
      if (newSession) await record(db, { action: 'entry_changed', ...about })
    }
    return oneEntry({ db }, person, id)
  })
}

/** Compares without minding the order of names, which one of the databases changes. */
const same = (a: unknown, b: unknown) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b))
const sorted = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(sorted)
  if (typeof value !== 'object' || value === null) return value
  return Object.fromEntries(
    Object.entries(value)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([name, each]) => [name, sorted(each)]),
  )
}

const titleOf = ({ fields }: StoredType, { own }: Pick<Writing, 'own'>) =>
  (own[fields.find(each => each.title)!.id] as string | undefined) ?? ''

/** The key someone chose, or one made from the title. */
async function chooseKey(
  db: Db,
  type: StoredType,
  chosen: string | undefined,
  title: string,
  before: StoredEntry | undefined,
  problems: Problem[],
): Promise<string> {
  const key = chosen ?? (makeKey(title, '-') || type.key)
  const taken = await similarKeys(db, type.id, key, before?.id)
  if (chosen === undefined) return freeKey(key, taken, '-')
  if (!isEntryKey(chosen))
    problems.push({ code: 'invalid_value', field: 'key', message: 'A key has small letters, digits, - and _.' })
  else if (taken.includes(chosen))
    problems.push({ code: 'already_exists', field: 'key', message: 'Another entry has this key.' })
  return chosen
}

/** The IDs of the types this person can see, or of those among them that were asked for. */
function seenTypes(person: Person, asked?: string[]) {
  const seen = person.types.map(each => each.id).filter(each => levelFor(person, each) !== 'none')
  return asked ? seen.filter(each => asked.includes(each)) : seen
}

export const searchEntries = (
  { db }: Tools,
  person: Person,
  { text, types, limit }: { text: string; types: string[] | undefined; limit: number },
): Promise<Linked[]> => searchTitles(db, person.brand.id, { text, types: seenTypes(person, types), limit })

export async function linkedFrom(
  { db }: Tools,
  person: Person,
  id: string,
  page: { after: string; limit: number },
): Promise<LinkBack[]> {
  await openEntry(db, person, id, 'view')
  const types = await listTypes(db, person.brand.id)
  const hidden = types.flatMap(each => each.fields.filter(field => field.hidden).map(field => field.id))
  return linksTo(db, person.brand.id, id, { types: seenTypes(person), hidden, ...page })
}
