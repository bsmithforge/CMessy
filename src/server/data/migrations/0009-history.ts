import { type Kysely, sql } from 'kysely'
import { json } from '../column-types.ts'

export async function up(db: Kysely<unknown>) {
  // One for each time someone worked on an entry, with what it said before that.
  await db.schema
    .createTable('revisions')
    .addColumn('id', 'text', column => column.primaryKey())
    .addColumn('brand_id', 'text', column => column.notNull())
    .addColumn('entry_id', 'text', column => column.notNull())
    .addColumn('language', 'text', column => column.notNull())
    // Counts up within one entry and language.
    .addColumn('number', 'integer', column => column.notNull())
    .addColumn('kind', 'text', column => column.notNull())
    .addColumn('before', json(db))
    .addColumn('made_by', 'text', column => column.notNull().references('users.id'))
    .addColumn('started_at', 'text', column => column.notNull())
    .addColumn('ended_at', 'text', column => column.notNull())
    .addColumn('restored_from', 'text')
    .addUniqueConstraint('revisions_number', ['entry_id', 'language', 'number'])
    .addForeignKeyConstraint('revisions_entry', ['brand_id', 'entry_id'], 'entries', ['brand_id', 'id'], each =>
      each.onDelete('cascade'),
    )
    .execute()

  // The files in them, which are kept for as long as these are.
  await db.schema
    .createTable('revision_files')
    .addColumn('brand_id', 'text', column => column.notNull())
    .addColumn('revision_id', 'text', column => column.notNull().references('revisions.id').onDelete('cascade'))
    .addColumn('field_id', 'text', column => column.notNull())
    .addColumn('file_id', 'text', column => column.notNull())
    .addPrimaryKeyConstraint('revision_files_key', ['revision_id', 'field_id', 'file_id'])
    .addForeignKeyConstraint('revision_files_file', ['brand_id', 'file_id'], 'files', ['brand_id', 'id'], each =>
      each.onDelete('cascade'),
    )
    .execute()
  await db.schema.createIndex('revision_files_back').on('revision_files').column('file_id').execute()

  // What a field was before its kind changed, for reading what was written until then.
  await db.schema
    .createTable('conversions')
    .addColumn('id', 'text', column => column.primaryKey())
    .addColumn('type_id', 'text', column => column.notNull().references('types.id').onDelete('cascade'))
    .addColumn('at', 'text', column => column.notNull())
    .addColumn('was', json(db), column => column.notNull())
    .addColumn('became', json(db), column => column.notNull())
    .execute()
  await db.schema.createIndex('conversions_type').on('conversions').column('type_id').execute()

  // Every entry starts with one. What was there before isn't known for those that were changed since.
  await sql`insert into revisions
    (id, brand_id, entry_id, language, number, kind, made_by, started_at, ended_at)
    select id, brand_id, id, 'main', 1, case when created_at = changed_at then 'added' else 'changed' end,
      changed_by, created_at, changed_at
    from entries`.execute(db)
}
