// The few things the two databases store differently.

import { type Kysely, PostgresAdapter } from 'kysely'

export const isPostgres = (db: Pick<Kysely<never>, 'getExecutor'>) =>
  db.getExecutor().adapter instanceof PostgresAdapter

type AnyDatabase = Kysely<unknown>
export const json = (db: AnyDatabase) => (isPostgres(db) ? ('jsonb' as const) : ('text' as const))

/** Only for the sign-in library's own tables. Everywhere else, times are text in UTC. */
export const libraryTime = (db: AnyDatabase) => (isPostgres(db) ? ('timestamptz' as const) : ('text' as const))
export const libraryFlag = (db: AnyDatabase) => (isPostgres(db) ? ('boolean' as const) : ('integer' as const))
