// Counts tries, so that passwords and codes can't be guessed.

import { createHash } from 'node:crypto'
import { sql } from 'kysely'
import type { Database } from './database.ts'

/** Hides the emails and addresses that people tried. */
const hidden = (key: string) => createHash('sha256').update(key).digest('base64url')

/** Counts one try. Returns how many minutes to wait, or 0 when it's allowed. */
export async function countTry(db: Database, key: string, most: number, minutes: number): Promise<number> {
  const now = new Date()
  const until = new Date(now.getTime() + minutes * 60_000).toISOString()
  await db.deleteFrom('rate_limits').where('until', '<', now.toISOString()).execute()
  const row = await db
    .insertInto('rate_limits')
    .values({ key: hidden(key), count: 1, until })
    .onConflict(conflict => conflict.column('key').doUpdateSet({ count: sql`rate_limits.count + 1` }))
    .returning(['count', 'until'])
    .executeTakeFirstOrThrow()
  return row.count > most ? Math.max(1, Math.ceil((Date.parse(row.until) - now.getTime()) / 60_000)) : 0
}

export async function forgetTries(db: Database, key: string) {
  await db.deleteFrom('rate_limits').where('key', '=', hidden(key)).execute()
}
