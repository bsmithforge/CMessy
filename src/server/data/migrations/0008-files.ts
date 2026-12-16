import type { Kysely } from 'kysely'

export async function up(db: Kysely<unknown>) {
  // What is known about each file. The file itself is in storage, under its ID.
  await db.schema
    .createTable('files')
    .addColumn('id', 'text', column => column.primaryKey())
    .addColumn('brand_id', 'text', column => column.notNull().references('brands.id'))
    .addColumn('name', 'text', column => column.notNull())
    .addColumn('type', 'text', column => column.notNull())
    .addColumn('size', 'integer', column => column.notNull())
    .addColumn('hash', 'text', column => column.notNull())
    .addColumn('width', 'integer')
    .addColumn('height', 'integer')
    .addColumn('description', 'text', column => column.notNull())
    .addColumn('added_by', 'text', column => column.notNull().references('users.id'))
    .addColumn('added_at', 'text', column => column.notNull())
    // When it will be deleted, because nothing uses it. Empty while something does.
    .addColumn('remove_at', 'text')
    // Who took it out of the last place it was used, and may still put it back.
    .addColumn('let_go_by', 'text', column => column.references('users.id'))
    .addUniqueConstraint('files_of_brand', ['brand_id', 'id'])
    .execute()
  await db.schema.createIndex('files_to_remove').on('files').column('remove_at').execute()

  // Where files are used in entries. The values of fields that hold files are kept only here.
  await db.schema
    .createTable('file_uses')
    .addColumn('brand_id', 'text', column => column.notNull())
    .addColumn('entry_id', 'text', column => column.notNull())
    .addColumn('field_id', 'text', column => column.notNull())
    .addColumn('language', 'text', column => column.notNull())
    .addColumn('file_id', 'text', column => column.notNull())
    .addColumn('place', 'integer', column => column.notNull())
    .addPrimaryKeyConstraint('file_uses_key', ['entry_id', 'field_id', 'language', 'file_id'])
    .addForeignKeyConstraint('file_uses_entry', ['brand_id', 'entry_id'], 'entries', ['brand_id', 'id'], each =>
      each.onDelete('cascade'),
    )
    .addForeignKeyConstraint('file_uses_file', ['brand_id', 'file_id'], 'files', ['brand_id', 'id'], each =>
      each.onDelete('cascade'),
    )
    .execute()
  await db.schema.createIndex('file_uses_back').on('file_uses').column('file_id').execute()

  // Files in notes, and the values of running fields that hold files.
  await db.schema
    .createTable('log_files')
    .addColumn('brand_id', 'text', column => column.notNull())
    .addColumn('log_id', 'text', column => column.notNull().references('log.id').onDelete('cascade'))
    .addColumn('file_id', 'text', column => column.notNull())
    .addColumn('place', 'integer', column => column.notNull())
    // 1 when only what it said before a correction has the file.
    .addColumn('earlier', 'integer', column => column.notNull())
    .addPrimaryKeyConstraint('log_files_key', ['log_id', 'file_id'])
    .addForeignKeyConstraint('log_files_file', ['brand_id', 'file_id'], 'files', ['brand_id', 'id'], each =>
      each.onDelete('cascade'),
    )
    .execute()
  await db.schema.createIndex('log_files_back').on('log_files').column('file_id').execute()
}
