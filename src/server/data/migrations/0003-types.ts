import type { Kysely } from 'kysely'
import { json } from '../column-types.ts'

export async function up(db: Kysely<unknown>) {
  await db.schema
    .createTable('types')
    .addColumn('id', 'text', column => column.primaryKey())
    .addColumn('brand_id', 'text', column => column.notNull().references('brands.id'))
    .addColumn('key', 'text', column => column.notNull())
    .addColumn('name', 'text', column => column.notNull())
    .addColumn('plural', 'text', column => column.notNull())
    .addColumn('icon', 'text', column => column.notNull())
    .addColumn('color', 'text', column => column.notNull())
    .addColumn('private', 'integer', column => column.notNull())
    .addColumn('fields', json(db), column => column.notNull())
    .addColumn('guidance', 'text', column => column.notNull())
    .addColumn('marker', 'integer', column => column.notNull())
    .addColumn('created_by', 'text', column => column.notNull().references('users.id'))
    .addColumn('created_at', 'text', column => column.notNull())
    .addUniqueConstraint('types_key', ['brand_id', 'key'])
    // Lets other tables point at a type together with its brand, so that two brands can't be mixed.
    .addUniqueConstraint('types_in_brand', ['brand_id', 'id'])
    .execute()

  // Values are kept in up to three places. Those that each language has for itself are in
  // "versions", formatted text is in "texts" so that lists stay fast, and the rest are in "entries".
  await db.schema
    .createTable('entries')
    .addColumn('id', 'text', column => column.primaryKey())
    .addColumn('brand_id', 'text', column => column.notNull())
    .addColumn('type_id', 'text', column => column.notNull())
    .addColumn('key', 'text', column => column.notNull())
    .addColumn('values', json(db), column => column.notNull())
    // Short text without capitals or accents, so that both databases sort it the same.
    .addColumn('sort', json(db), column => column.notNull())
    .addColumn('marker', 'integer', column => column.notNull())
    .addColumn('created_by', 'text', column => column.notNull().references('users.id'))
    .addColumn('created_at', 'text', column => column.notNull())
    .addColumn('changed_by', 'text', column => column.notNull().references('users.id'))
    .addColumn('changed_at', 'text', column => column.notNull())
    .addColumn('trashed_at', 'text')
    .addUniqueConstraint('entries_key', ['type_id', 'key'])
    .addUniqueConstraint('entries_in_brand', ['brand_id', 'id'])
    .addForeignKeyConstraint('entries_type', ['brand_id', 'type_id'], 'types', ['brand_id', 'id'])
    .execute()
  await db.schema.createIndex('entries_of_type').on('entries').columns(['brand_id', 'type_id', 'trashed_at']).execute()

  await db.schema
    .createTable('versions')
    .addColumn('brand_id', 'text', column => column.notNull())
    .addColumn('entry_id', 'text', column => column.notNull())
    // "main" for types that don't use languages.
    .addColumn('language', 'text', column => column.notNull())
    .addColumn('values', json(db), column => column.notNull())
    .addColumn('sort', json(db), column => column.notNull())
    .addColumn('marker', 'integer', column => column.notNull())
    .addPrimaryKeyConstraint('versions_key', ['entry_id', 'language'])
    .addForeignKeyConstraint('versions_entry', ['brand_id', 'entry_id'], 'entries', ['brand_id', 'id'], each =>
      each.onDelete('cascade'),
    )
    .execute()

  await db.schema
    .createTable('texts')
    .addColumn('entry_id', 'text', column => column.notNull())
    .addColumn('language', 'text', column => column.notNull())
    .addColumn('field_id', 'text', column => column.notNull())
    .addColumn('text', 'text', column => column.notNull())
    .addPrimaryKeyConstraint('texts_key', ['entry_id', 'language', 'field_id'])
    .addForeignKeyConstraint('texts_version', ['entry_id', 'language'], 'versions', ['entry_id', 'language'], each =>
      each.onDelete('cascade'),
    )
    .execute()
}
