import type { Kysely } from 'kysely'
import { json } from '../column-types.ts'

export async function up(db: Kysely<unknown>) {
  await db.schema
    .createTable('log')
    .addColumn('id', 'text', column => column.primaryKey())
    .addColumn('brand_id', 'text', column => column.notNull())
    .addColumn('entry_id', 'text', column => column.notNull())
    // The running field, also one that only this entry has. Empty for a note.
    .addColumn('field_id', 'text')
    .addColumn('at', 'text', column => column.notNull())
    // Set when only a day was given. "at" is then the middle of it.
    .addColumn('day', 'text')
    // Empty when the field was emptied. What a link points to is in log_links.
    .addColumn('value', json(db))
    .addColumn('text', 'text', column => column.notNull())
    // All of it without capitals or accents, for searching.
    .addColumn('words', 'text', column => column.notNull())
    // What it said before each correction.
    .addColumn('earlier', json(db), column => column.notNull().defaultTo('[]'))
    // Sent along when adding something, so that trying again after a lost answer doesn't add it twice.
    .addColumn('once', 'text')
    .addColumn('marker', 'integer', column => column.notNull())
    .addColumn('added_by', 'text', column => column.notNull().references('users.id'))
    .addColumn('added_at', 'text', column => column.notNull())
    .addColumn('removed_by', 'text', column => column.references('users.id'))
    .addColumn('removed_at', 'text')
    .addForeignKeyConstraint('log_entry', ['brand_id', 'entry_id'], 'entries', ['brand_id', 'id'], each =>
      each.onDelete('cascade'),
    )
    .execute()
  // Has everything needed to find out when something was last added, without reading the rows.
  await db.schema.createIndex('log_of_entry').on('log').columns(['entry_id', 'field_id', 'removed_at', 'at']).execute()
  await db.schema.createIndex('log_once').on('log').columns(['brand_id', 'once']).unique().execute()

  // What notes link to, and the values of running links.
  await db.schema
    .createTable('log_links')
    .addColumn('brand_id', 'text', column => column.notNull())
    .addColumn('log_id', 'text', column => column.notNull().references('log.id').onDelete('cascade'))
    .addColumn('to_id', 'text', column => column.notNull())
    .addColumn('place', 'integer', column => column.notNull())
    .addPrimaryKeyConstraint('log_links_key', ['log_id', 'to_id'])
    .addForeignKeyConstraint('log_links_to', ['brand_id', 'to_id'], 'entries', ['brand_id', 'id'], each =>
      each.onDelete('cascade'),
    )
    .execute()
  await db.schema.createIndex('log_links_back').on('log_links').column('to_id').execute()
}
