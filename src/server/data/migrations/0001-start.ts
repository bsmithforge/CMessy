import type { Kysely } from 'kysely'
import { json } from '../column-types.ts'

export async function up(db: Kysely<unknown>) {
  await db.schema
    .createTable('install_settings')
    .addColumn('name', 'text', column => column.primaryKey())
    .addColumn('value', json(db), column => column.notNull())
    .execute()

  await db.schema
    .createTable('jobs')
    .addColumn('id', 'text', column => column.primaryKey())
    .addColumn('kind', 'text', column => column.notNull())
    .addColumn('key', 'text', column => column.unique())
    .addColumn('details', json(db), column => column.notNull())
    .addColumn('run_at', 'text')
    .addColumn('claimed_until', 'text')
    .addColumn('attempts', 'integer', column => column.notNull().defaultTo(0))
    .addColumn('error', 'text')
    .execute()
  await db.schema.createIndex('jobs_due').on('jobs').column('run_at').execute()
}
