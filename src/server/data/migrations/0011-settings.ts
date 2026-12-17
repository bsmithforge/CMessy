import type { Kysely } from 'kysely'

export async function up(db: Kysely<unknown>) {
  // One at a time, because SQLite can't add several at once.
  const brands = () => db.schema.alterTable('brands')
  await brands().addColumn('color', 'text').execute()
  await brands()
    .addColumn('logo', 'text', column => column.references('files.id'))
    .execute()
  await brands()
    .addColumn('versions', 'integer', column => column.notNull().defaultTo(50))
    .execute()
  await brands()
    .addColumn('marker', 'integer', column => column.notNull().defaultTo(1))
    .execute()
}
