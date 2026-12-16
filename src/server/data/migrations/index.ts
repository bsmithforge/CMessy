// Every change to the database, in order. Once released, a change is never edited or removed.

import type { Migration } from 'kysely/migration'
import * as start from './0001-start.ts'

export const migrations: Record<string, Migration> = {
  '0001-start': start,
}
