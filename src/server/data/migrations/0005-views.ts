import type { Kysely } from 'kysely'
import { json } from '../column-types.ts'

export async function up(db: Kysely<unknown>) {
  // The fields that an entry has for itself, by kind and name, so that lists can be shaped by them.
  await db.schema
    .alterTable('entries')
    .addColumn('extra_values', json(db), column => column.notNull().defaultTo('{}'))
    .execute()

  // Every word someone wrote, without capitals or accents, for searching. Apart from the rest,
  // because long texts would slow lists down.
  await db.schema
    .createTable('words')
    .addColumn('entry_id', 'text', column => column.notNull())
    .addColumn('language', 'text', column => column.notNull())
    // The field, or the kind and name of one that only this entry has.
    .addColumn('field_id', 'text', column => column.notNull())
    .addColumn('text', 'text', column => column.notNull())
    .addPrimaryKeyConstraint('words_key', ['entry_id', 'language', 'field_id'])
    .addForeignKeyConstraint('words_version', ['entry_id', 'language'], 'versions', ['entry_id', 'language'], each =>
      each.onDelete('cascade'),
    )
    .execute()

  await db.schema
    .createTable('views')
    .addColumn('id', 'text', column => column.primaryKey())
    .addColumn('brand_id', 'text', column => column.notNull())
    .addColumn('type_id', 'text', column => column.notNull())
    .addColumn('user_id', 'text', column => column.notNull().references('users.id'))
    .addColumn('name', 'text', column => column.notNull())
    .addColumn('shared', 'integer', column => column.notNull())
    .addColumn('shape', json(db), column => column.notNull())
    .addColumn('marker', 'integer', column => column.notNull())
    .addColumn('created_at', 'text', column => column.notNull())
    .addForeignKeyConstraint('views_type', ['brand_id', 'type_id'], 'types', ['brand_id', 'id'], each =>
      each.onDelete('cascade'),
    )
    .execute()
  await db.schema.createIndex('views_of_type').on('views').columns(['brand_id', 'type_id']).execute()
}
