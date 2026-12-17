import type { Kysely } from 'kysely'
import { json } from '../column-types.ts'

export async function up(db: Kysely<unknown>) {
  // What each person has on their home screen. Nobody has one until they arrange it.
  await db.schema
    .createTable('homes')
    .addColumn('brand_id', 'text', column => column.notNull())
    .addColumn('user_id', 'text', column => column.notNull())
    .addColumn('widgets', json(db), column => column.notNull())
    .addPrimaryKeyConstraint('homes_key', ['brand_id', 'user_id'])
    .addForeignKeyConstraint('homes_member', ['brand_id', 'user_id'], 'members', ['brand_id', 'user_id'], each =>
      each.onDelete('cascade'),
    )
    .execute()
}
