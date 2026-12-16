// The values of one field, across every entry of its type.

import { type RawBuilder, sql } from 'kysely'
import { rules, wordsIn } from '../../shared/fields/index.ts'
import { entriesIn } from '../../shared/text/links.ts'
import { isPostgres } from './column-types.ts'
import type { Database } from './database.ts'
import { readJson } from './tables.ts'
import type { StoredField } from './types.ts'

export interface FieldValue {
  entry: string
  language: string
  value: unknown
}

/** For types without languages, and for values that all languages share. */
export const mainLanguage = 'main'

type Place = 'entries' | 'versions' | 'texts' | 'links'
export const placeOf = ({ kind, perLanguage }: Pick<StoredField, 'kind' | 'perLanguage'>): Place =>
  kind === 'link' ? 'links' : kind === 'rich_text' ? 'texts' : perLanguage ? 'versions' : 'entries'

const entriesOf = (db: Database, type: string) => db.selectFrom('entries').select('id').where('type_id', '=', type)

/** Reads every value of a field, apart from links, also from entries in the trash. Empty ones are left out. */
export async function readField(db: Database, type: string, field: StoredField): Promise<FieldValue[]> {
  const place = placeOf(field)
  if (place === 'texts')
    return db
      .selectFrom('texts')
      .select(['entry_id as entry', 'language', 'text as value'])
      .where('field_id', '=', field.id)
      .where('entry_id', 'in', entriesOf(db, type))
      .orderBy('entry_id')
      .execute()
  // As text, because one of the databases would otherwise give back text without its quotes.
  const value = sql<string | null>`cast(${sql.ref('values')} -> ${sql.lit(field.id)} as text)`.as('value')
  const rows =
    place === 'versions'
      ? await db
          .selectFrom('versions')
          .select(['entry_id as entry', 'language', value])
          .where('entry_id', 'in', entriesOf(db, type))
          .orderBy('entry_id')
          .execute()
      : (
          await db
            .selectFrom('entries')
            .select(['id as entry', value])
            .where('type_id', '=', type)
            .orderBy('id')
            .execute()
        ).map(each => ({ ...each, language: mainLanguage }))
  return rows.filter(each => each.value !== null).map(each => ({ ...each, value: JSON.parse(each.value!) }))
}

/** Removes every value of a field. */
export async function clearField(db: Database, type: string, field: StoredField) {
  const place = placeOf(field)
  await db.deleteFrom('words').where('field_id', '=', field.id).where('entry_id', 'in', entriesOf(db, type)).execute()
  if (place === 'texts')
    await db.deleteFrom('texts').where('field_id', '=', field.id).where('entry_id', 'in', entriesOf(db, type)).execute()
  // Formatted text can link to other entries too.
  if (place === 'links' || place === 'texts') {
    await db.deleteFrom('links').where('field_id', '=', field.id).where('from_id', 'in', entriesOf(db, type)).execute()
    return
  }
  const without = (column: string): RawBuilder<string> =>
    isPostgres(db)
      ? sql`${sql.ref(column)} - ${sql.lit(field.id)}`
      : sql`json_remove(${sql.ref(column)}, ${sql.lit(`$."${field.id}"`)})`
  const change = { values: without('values'), sort: without('sort') }
  if (place === 'versions')
    await db.updateTable('versions').set(change).where('entry_id', 'in', entriesOf(db, type)).execute()
  else await db.updateTable('entries').set(change).where('type_id', '=', type).execute()
}

/** Stores values for a field that has none yet. Raises each marker, so that nobody saves over them unseen. */
export async function writeField(db: Database, field: StoredField, values: FieldValue[]) {
  const place = placeOf(field)
  for (const { entry, language, value } of values) {
    const words = wordsIn(field.kind, value)
    const row = { entry_id: entry, language, field_id: field.id, text: words }
    if (words) await db.insertInto('words').values(row).execute()
    if (place === 'texts') {
      await db
        .insertInto('texts')
        .values({ entry_id: entry, language, field_id: field.id, text: value as string })
        .execute()
      await linkText(db, { entry, language, field: field.id }, entriesIn(value as string))
      await db
        .updateTable('versions')
        .set(({ eb }) => ({ marker: eb('marker', '+', 1) }))
        .where('entry_id', '=', entry)
        .where('language', '=', language)
        .execute()
      continue
    }
    const sort = rules[field.kind].sort?.(value)
    const add = (column: string, added: unknown): RawBuilder<string> =>
      isPostgres(db)
        ? sql`${sql.ref(column)} || ${JSON.stringify({ [field.id]: added })}::jsonb`
        : sql`json_set(${sql.ref(column)}, ${sql.lit(`$."${field.id}"`)}, json(${JSON.stringify(added)}))`
    const change = {
      values: add('values', value),
      ...(sort === undefined ? {} : { sort: add('sort', sort) }),
      marker: sql<number>`marker + 1`,
    }
    if (place === 'versions')
      await db
        .updateTable('versions')
        .set(change)
        .where('entry_id', '=', entry)
        .where('language', '=', language)
        .execute()
    else await db.updateTable('entries').set(change).where('id', '=', entry).execute()
  }
}

/** Remembers what a text links to, apart from what isn't there any more. */
async function linkText(db: Database, at: { entry: string; language: string; field: string }, ids: string[]) {
  if (!ids.length) return
  const rows = await db
    .selectFrom('entries')
    .innerJoin('entries as from', 'from.brand_id', 'entries.brand_id')
    .select(['entries.brand_id', 'from.id as from_id', 'entries.id as to_id'])
    .where('from.id', '=', at.entry)
    .where('entries.id', 'in', ids)
    .whereRef('entries.id', '!=', 'from.id')
    .execute()
  const links = rows.map(each => ({
    ...each,
    field_id: at.field,
    language: at.language,
    place: ids.indexOf(each.to_id),
  }))
  if (links.length) await db.insertInto('links').values(links).execute()
}

/** Keeps the values of a field when they have to be stored elsewhere from now on. */
export async function moveField(db: Database, type: string, from: StoredField, to: StoredField) {
  const values = await readField(db, type, from)
  await clearField(db, type, from)
  await writeField(db, to, values)
}

/** What entries are called, for showing a few of them. */
export async function titlesOf(db: Database, type: string, fields: StoredField[]): Promise<Map<string, string>> {
  const title = fields.find(each => each.title)!
  const found = await readField(db, type, title)
  return new Map(found.map(each => [each.entry, each.value as string]))
}

/** The options of a choice that at least one entry uses, or used before if every value was kept. */
export async function usedOptions(db: Database, type: string, field: StoredField): Promise<Set<string>> {
  const found = await readField(db, type, field)
  const records = await db
    .selectFrom('log')
    .select(['earlier', sql<string | null>`cast(value as text)`.as('value')])
    .where('field_id', '=', field.id)
    .where('entry_id', 'in', entriesOf(db, type))
    .execute()
  const kept = records.flatMap(({ value, earlier }) => [
    value === null ? undefined : JSON.parse(value),
    ...readJson(earlier).map(each => each.value),
  ])
  return new Set([...found.map(each => each.value), ...kept].flatMap(each => (each ?? []) as string | string[]))
}
