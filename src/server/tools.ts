import type { Openings } from './actions/openings.ts'
import type { Database } from './data/database.ts'
import type { Sessions } from './data/sign-in.ts'
import type { Storage } from './data/storage.ts'
import type { Themes } from './data/themes.ts'

/** What actions work with. */
export interface Tools {
  db: Database
  sessions: Sessions
  /** The public address, or empty if nobody has set it. */
  address: string
  files: Storage
  themes: Themes
  openings: Openings
  /** The most that one file can have, in bytes. */
  mostUpload: number
}
