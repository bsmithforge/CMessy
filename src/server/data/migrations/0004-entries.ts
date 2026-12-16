import type { Kysely } from 'kysely'
import { json } from '../column-types.ts'

export async function up(db: Kysely<unknown>) {
  // Lets one query find what any entry is called, whatever its type.
  await db.schema
    .alterTable('types')
    .addColumn('title_field', 'text', column => column.notNull().defaultTo(''))
    .execute()
  const types = db.withTables<{ types: { id: string; fields: unknown; title_field: string } }>()
  for (const { id, fields } of await types.selectFrom('types').select(['id', 'fields']).execute()) {
    const all = (typeof fields === 'string' ? JSON.parse(fields) : fields) as { id: string; title: boolean }[]
    const title = all.find(each => each.title)
    if (title) await types.updateTable('types').set({ title_field: title.id }).where('id', '=', id).execute()
  }

  // Fields that only this entry has.
  await db.schema
    .alterTable('entries')
    .addColumn('extra', json(db), column => column.notNull().defaultTo('[]'))
    .execute()
  // Whether the key still follows the title. It stops once the first session of writing is over.
  await db.schema
    .alterTable('entries')
    .addColumn('key_follows', 'integer', column => column.notNull().defaultTo(0))
    .execute()
  // Sent along when adding an entry, so that trying again after a lost answer doesn't add a second one.
  await db.schema.alterTable('entries').addColumn('once', 'text').execute()
  await db.schema.createIndex('entries_once').on('entries').columns(['brand_id', 'once']).unique().execute()
  await db.schema.createIndex('entries_trashed').on('entries').column('trashed_at').execute()

  // Links are kept only here, so they work in both directions and end when either side is deleted.
  await db.schema
    .createTable('links')
    .addColumn('brand_id', 'text', column => column.notNull())
    .addColumn('from_id', 'text', column => column.notNull())
    // The field, or one that only this entry has.
    .addColumn('field_id', 'text', column => column.notNull())
    .addColumn('language', 'text', column => column.notNull())
    .addColumn('to_id', 'text', column => column.notNull())
    .addColumn('place', 'integer', column => column.notNull())
    .addPrimaryKeyConstraint('links_key', ['from_id', 'field_id', 'language', 'to_id'])
    .addForeignKeyConstraint('links_from', ['brand_id', 'from_id'], 'entries', ['brand_id', 'id'], each =>
      each.onDelete('cascade'),
    )
    .addForeignKeyConstraint('links_to', ['brand_id', 'to_id'], 'entries', ['brand_id', 'id'], each =>
      each.onDelete('cascade'),
    )
    .execute()
  await db.schema.createIndex('links_back').on('links').columns(['to_id', 'from_id']).execute()
}
