import { type Kysely, sql } from 'kysely'

export async function up(db: Kysely<unknown>) {
  // What the sends of each cell come to, so that a list can ask about them without counting.
  await db.schema
    .alterTable('releases')
    .addColumn('sent_times', 'integer', column => column.notNull().defaultTo(0))
    .execute()
  await db.schema.alterTable('releases').addColumn('sent_last', 'text').execute()
  // The fingerprint of the last send, and of what the cell would send now. They differ once it changed.
  await db.schema.alterTable('releases').addColumn('sent_print', 'text').execute()
  await db.schema.alterTable('releases').addColumn('print', 'text').execute()

  const same = sql`sends.entry_id = releases.entry_id and sends.language = releases.language
    and sends.channel_id = releases.channel_id`
  const last = (column: string) =>
    sql`(select ${sql.ref(`sends.${column}`)} from sends where ${same} order by sends.at desc, sends.id desc limit 1)`
  await sql`update releases set
    sent_times = (select count(*) from sends where ${same}),
    sent_last = ${last('at')},
    sent_print = ${last('fingerprint')},
    print = ${last('fingerprint')}`.execute(db)
}
