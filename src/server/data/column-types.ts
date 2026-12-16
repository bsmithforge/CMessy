import { type Kysely, PostgresAdapter } from 'kysely'

/** The best way to store JSON in each database. */
export const json = (db: Kysely<unknown>) =>
  db.getExecutor().adapter instanceof PostgresAdapter ? ('jsonb' as const) : ('text' as const)
