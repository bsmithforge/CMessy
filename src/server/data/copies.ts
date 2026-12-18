// What is stored a second time, in a form that lists can be sorted, filtered and searched by.
// It is always made from the values, so it can be made again at any time.

import { sql } from 'kysely'
import { rules, wordsIn } from '../../shared/fields/index.ts'
import { everyWay, type Translations } from '../../shared/translations.ts'
import type { Kind } from '../../shared/types.ts'
import { extraKey } from '../../shared/views.ts'
import { type Database, save } from './database.ts'
import type { StoredEntry, StoredValues } from './entries.ts'
import { readInstall, writeInstall } from './install.ts'
import { mainLanguage } from './languages.ts'
import { readJson } from './tables.ts'
import { listTypes, type StoredField } from './types.ts'

/** Goes up whenever the copies are made differently. Everything is then copied again at the next start. */
const copiesVersion = 3

export interface Copies {
  sort: { shared: Record<string, string>; own: Record<string, string> }
  extra: Record<string, unknown>
  /** By field. Of formatted text, only what was given. */
  words: Record<string, string>
}

export function copiesOf(
  fields: StoredField[],
  { shared, own, extra, texts }: Pick<StoredEntry, 'shared' | 'own' | 'extra' | 'texts'>,
): Copies {
  const copies: Copies = { sort: { shared: {}, own: {} }, extra: {}, words: {} }
  const add = (kind: StoredField['kind'], key: string, value: unknown, sort: Record<string, string>) => {
    const short = rules[kind].sort?.(value)
    if (short !== undefined) sort[key] = short
    const words = wordsIn(kind, value)
    if (words) copies.words[key] = words
  }
  const both: ['shared' | 'own', StoredValues][] = [
    ['shared', shared],
    ['own', own],
  ]
  for (const { id, kind } of fields) {
    for (const [place, values] of both) if (values[id] !== undefined) add(kind, id, values[id], copies.sort[place])
    if (texts[id]) add(kind, id, texts[id], {})
  }
  for (const { id, kind, name, value, running } of extra) {
    const key = extraKey(kind, name)
    if (kind === 'link' || kind === 'file') copies.extra[key] = id
    // Its records are kept under its ID.
    if (running) copies.extra[`id:${key}`] = id
    if (value === undefined) continue
    copies.extra[key] = value
    add(kind, key, value, copies.sort.shared)
  }
  return copies
}

/**
 * What searching looks through in an item of the log: a note, or a value with a remark in plain text,
 * and what they say in other languages.
 */
export const logWords = (kind: Kind | undefined, value: unknown, text: string, translations: Translations = {}) =>
  [
    kind && value !== undefined ? wordsIn(kind, value) : '',
    ...everyWay({ text, translations }, 'text').map(each => wordsIn(kind ? 'long_text' : 'rich_text', each)),
  ]
    .filter(Boolean)
    .join('\n')

/** Replaces the words of an entry, apart from those of the fields to keep. */
export async function writeWords(
  db: Database,
  entry: string,
  language: string,
  words: Record<string, string>,
  keep: string[] = [],
) {
  await db
    .deleteFrom('words')
    .where('entry_id', '=', entry)
    .where('language', '=', language)
    .$if(keep.length > 0, query => query.where('field_id', 'not in', keep))
    .execute()
  const rows = Object.entries(words).map(([field_id, text]) => ({ entry_id: entry, language, field_id, text }))
  if (rows.length) await db.insertInto('words').values(rows).execute()
}

/** Copies everything again if an earlier version did it differently, or not at all. */
export async function refreshCopies(db: Database) {
  if ((await readInstall(db, 'copies')) === copiesVersion) return
  for (const { id: brand } of await db.selectFrom('brands').select('id').execute())
    for (const { id, fields } of await listTypes(db, brand)) await refreshType(db, id, fields)
  await writeInstall(db, 'copies', copiesVersion)
}

async function refreshType(db: Database, type: string, fields: StoredField[]) {
  let after = ''
  for (;;) {
    const entries = await db
      .selectFrom('entries')
      .select(['id', 'values', 'extra'])
      .where('type_id', '=', type)
      .where('id', '>', after)
      .orderBy('id')
      .limit(200)
      .execute()
    if (!entries.length) return
    const ids = entries.map(each => each.id)
    after = ids.at(-1)!
    const versions = await db.selectFrom('versions').selectAll().where('entry_id', 'in', ids).execute()
    const texts = await db.selectFrom('texts').selectAll().where('entry_id', 'in', ids).execute()
    const log = await db
      .selectFrom('log')
      .select(['id', 'entry_id', 'field_id', 'text'])
      .select(sql<string | null>`cast(value as text)`.as('value'))
      .select(sql<string>`cast(translations as text)`.as('translations'))
      .where('entry_id', 'in', ids)
      .execute()
    await save(db, async db => {
      for (const { id, ...entry } of entries)
        for (const { language, values } of versions.filter(each => each.entry_id === id)) {
          const mine = texts.filter(each => each.entry_id === id && each.language === language)
          // Another language only has its own values. What all share is copied with the first one.
          const isFirst = language === mainLanguage
          const copies = copiesOf(fields, {
            shared: isFirst ? readJson(entry.values) : {},
            own: readJson(values),
            extra: isFirst ? readJson(entry.extra) : [],
            texts: Object.fromEntries(mine.map(each => [each.field_id, each.text])),
          })
          const shared = { sort: JSON.stringify(copies.sort.shared), extra_values: JSON.stringify(copies.extra) }
          if (isFirst) await db.updateTable('entries').set(shared).where('id', '=', id).execute()
          await db
            .updateTable('versions')
            .set({ sort: JSON.stringify(copies.sort.own) })
            .where('entry_id', '=', id)
            .where('language', '=', language)
            .execute()
          await writeWords(db, id, language, copies.words)
        }
      for (const { id, entry_id, field_id, value, text, translations } of log) {
        const extra = readJson(entries.find(each => each.id === entry_id)!.extra)
        const kind = [...fields, ...extra].find(each => each.id === field_id)?.kind
        const words = logWords(kind, value === null ? undefined : JSON.parse(value), text, JSON.parse(translations))
        await db.updateTable('log').set({ words }).where('id', '=', id).execute()
      }
    })
  }
}
