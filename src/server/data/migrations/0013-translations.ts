import type { Kysely } from 'kysely'
import { json } from '../column-types.ts'

export async function up(db: Kysely<unknown>) {
  // What their names and text say in other languages, beside the original. Fields and options keep theirs
  // with the rest of the type's fields.
  for (const table of ['types', 'views', 'files', 'log'])
    await db.schema
      .alterTable(table)
      .addColumn('translations', json(db), column => column.notNull().defaultTo('{}'))
      .execute()
}
