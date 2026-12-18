import type { Kysely } from 'kysely'
import { json } from '../column-types.ts'

export async function up(db: Kysely<unknown>) {
  // Each time a release went out, with an exact copy of what went.
  await db.schema
    .createTable('sends')
    .addColumn('id', 'text', column => column.primaryKey())
    .addColumn('brand_id', 'text', column => column.notNull())
    .addColumn('entry_id', 'text', column => column.notNull())
    .addColumn('language', 'text', column => column.notNull())
    .addColumn('channel_id', 'text', column => column.notNull())
    // When it went out, which can be earlier than when it was recorded.
    .addColumn('at', 'text', column => column.notNull())
    .addColumn('link', 'text')
    .addColumn('note', 'text', column => column.notNull().defaultTo(''))
    .addColumn('copy', json(db), column => column.notNull())
    // Of the entry's own shared values and the channel's text, to see whether they changed since.
    .addColumn('fingerprint', 'text', column => column.notNull())
    // The required fields that were empty.
    .addColumn('missing', json(db), column => column.notNull().defaultTo('[]'))
    // The plan that recording it cleared, to bring back if it was a mistake.
    .addColumn('planned_on', 'text')
    .addColumn('planned_at', 'text')
    .addColumn('marker', 'integer', column => column.notNull())
    .addColumn('added_by', 'text', column => column.notNull().references('users.id'))
    .addColumn('added_at', 'text', column => column.notNull())
    .addColumn('changed_by', 'text', column => column.notNull().references('users.id'))
    .addColumn('changed_at', 'text', column => column.notNull())
    .addForeignKeyConstraint(
      'sends_release',
      ['entry_id', 'language', 'channel_id'],
      'releases',
      ['entry_id', 'language', 'channel_id'],
      each => each.onDelete('cascade'),
    )
    .execute()
  await db.schema.createIndex('sends_release').on('sends').columns(['entry_id', 'language', 'channel_id']).execute()

  // The files in each copy, which are kept for as long as it is.
  await db.schema
    .createTable('send_files')
    .addColumn('brand_id', 'text', column => column.notNull())
    .addColumn('send_id', 'text', column => column.notNull().references('sends.id').onDelete('cascade'))
    .addColumn('file_id', 'text', column => column.notNull())
    .addPrimaryKeyConstraint('send_files_key', ['send_id', 'file_id'])
    .addForeignKeyConstraint('send_files_file', ['brand_id', 'file_id'], 'files', ['brand_id', 'id'], each =>
      each.onDelete('cascade'),
    )
    .execute()
  await db.schema.createIndex('send_files_back').on('send_files').column('file_id').execute()

  // Fields say whether they go out with a send. Those of types that send do, apart from email and phone.
  const types = db as Kysely<{ types: { id: string; sending: number; fields: string | Field[] } }>
  for (const each of await types.selectFrom('types').select(['id', 'sending', 'fields']).execute()) {
    const fields = typeof each.fields === 'string' ? (JSON.parse(each.fields) as Field[]) : each.fields
    const shared = fields.map(field => ({
      ...field,
      shared: each.sending === 1 && field.kind !== 'email' && field.kind !== 'phone',
    }))
    await types
      .updateTable('types')
      .set({ fields: JSON.stringify(shared) })
      .where('id', '=', each.id)
      .execute()
  }
}

/** As it was stored before this change. */
interface Field {
  kind: string
}
