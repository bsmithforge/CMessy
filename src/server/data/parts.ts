// What the entries of a type have in common that isn't part of the type itself.

import { sql } from 'kysely'
import type { Database } from './database.ts'
import type { StoredExtra } from './entries.ts'
import { readJson } from './tables.ts'

/** Every field that an entry has for itself, apart from those in the trash. */
export async function extrasOf(db: Database, type: string): Promise<StoredExtra[]> {
  const rows = await db
    .selectFrom('entries')
    .select('extra')
    .where('type_id', '=', type)
    .where('trashed_at', 'is', null)
    .where(sql<boolean>`${sql.ref('extra')} <> '[]'`)
    .orderBy('id')
    .execute()
  return rows.flatMap(each => readJson(each.extra))
}

/** Every entry that has fields for itself, also in the trash. */
export async function entriesWithExtra(db: Database, type: string): Promise<string[]> {
  const rows = await db
    .selectFrom('entries')
    .select('id')
    .where('type_id', '=', type)
    .where(sql<boolean>`${sql.ref('extra')} <> '[]'`)
    .orderBy('id')
    .execute()
  return rows.map(each => each.id)
}

/** What some people are called, also those who left. */
export const namesOf = async (db: Database, ids: string[]) =>
  ids.length ? db.selectFrom('users').select(['id', 'name']).where('id', 'in', ids).execute() : []

/** Everyone who belongs here, and everyone who wrote in an entry of this type before they left. */
export const peopleOf = (db: Database, brand: string, type: string) =>
  db
    .selectFrom('users')
    .select(['id', 'name'])
    .where(({ or, eb, selectFrom }) =>
      or([
        eb('id', 'in', selectFrom('members').select('user_id').where('brand_id', '=', brand)),
        eb('id', 'in', selectFrom('entries').select('created_by').where('type_id', '=', type)),
        eb('id', 'in', selectFrom('entries').select('changed_by').where('type_id', '=', type)),
      ]),
    )
    .execute()
