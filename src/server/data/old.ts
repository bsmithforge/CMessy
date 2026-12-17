// What has run out, and is of no use to anyone any more.

import { signInDays } from '../../shared/activity.ts'
import type { Database } from './database.ts'

export async function removeOld(db: Database) {
  const now = new Date().toISOString()
  const before = new Date(Date.now() - signInDays * 24 * 60 * 60 * 1000).toISOString()
  await db.deleteFrom('sessions').where('expires_at', '<', now).execute()
  await db.deleteFrom('password_links').where('expires_at', '<', now).execute()
  await db.deleteFrom('rate_limits').where('until', '<', now).execute()
  // Those that ran out are still listed for a while, so that someone can be invited again.
  await db
    .deleteFrom('invitations')
    .where(({ or, and, eb }) =>
      or([eb('ended_at', '<', before), and([eb('ended', 'is', null), eb('expires_at', '<', before)])]),
    )
    .execute()
  await db.deleteFrom('activity').where('action', '=', 'signed_in').where('at', '<', before).execute()
}
