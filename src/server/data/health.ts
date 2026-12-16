import { sql } from 'kysely'
import type { Database } from './database.ts'

export const isReachable = (db: Database) =>
  sql`select 1`.execute(db).then(
    () => true,
    () => false,
  )
