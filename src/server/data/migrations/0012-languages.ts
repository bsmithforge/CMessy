import { type Kysely, sql } from 'kysely'

export async function up(db: Kysely<unknown>) {
  // The languages a place writes in. One that is removed keeps its text, hidden, in case it comes back.
  await db.schema
    .createTable('languages')
    .addColumn('brand_id', 'text', column => column.notNull().references('brands.id').onDelete('cascade'))
    .addColumn('code', 'text', column => column.notNull())
    .addColumn('place', 'integer', column => column.notNull())
    .addColumn('removed_at', 'text')
    .addPrimaryKeyConstraint('languages_key', ['brand_id', 'code'])
    .execute()
  await sql`insert into languages (brand_id, code, place) select id, default_language, 0 from brands`.execute(db)

  // Whether a type shows its other languages, and which one it was written in first. That one is kept as
  // "main", together with what all languages share, so switching languages on and off moves nothing.
  const types = () => db.schema.alterTable('types')
  await types()
    .addColumn('languages', 'integer', column => column.notNull().defaultTo(0))
    .execute()
  await types()
    .addColumn('language', 'text', column => column.notNull().defaultTo('en'))
    .execute()
  await sql`update types set language = (select default_language from brands where brands.id = types.brand_id)`.execute(
    db,
  )
}
