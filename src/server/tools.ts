import type { Database } from './data/database.ts'
import type { Sessions } from './data/sign-in.ts'

/** What actions work with. */
export interface Tools {
  db: Database
  sessions: Sessions
  /** The public address, or empty if nobody has set it. */
  address: string
}
