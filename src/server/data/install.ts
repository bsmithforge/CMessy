// Facts about the whole install, rather than about one brand.

import { createHmac } from 'node:crypto'
import { sql } from 'kysely'
import type { Database } from './database.ts'
import { readJson } from './tables.ts'

interface InstallSettings {
  /** Claims a new install. Removed once that has happened. */
  setup_code: string
  /** Shows when the app secret has changed, without giving it away. */
  secret_mark: string
  /** How the copies for lists and searching were made. */
  copies: number
}

export async function readInstall<Name extends keyof InstallSettings>(db: Database, name: Name) {
  const row = await db.selectFrom('install_settings').select('value').where('name', '=', name).executeTakeFirst()
  return row && readJson<{ is: InstallSettings[Name] }>(row.value as { is: InstallSettings[Name] }).is
}

export async function writeInstall<Name extends keyof InstallSettings>(
  db: Database,
  name: Name,
  value: InstallSettings[Name],
) {
  // In an object, because a plain text would come back from PostgreSQL without its quotes.
  const stored = JSON.stringify({ is: value })
  await db
    .insertInto('install_settings')
    .values({ name, value: stored })
    .onConflict(conflict => conflict.column('name').doUpdateSet({ value: stored }))
    .execute()
}

/** Returns false when it was already gone. */
export async function removeInstall(db: Database, name: keyof InstallSettings) {
  const { numDeletedRows } = await db.deleteFrom('install_settings').where('name', '=', name).executeTakeFirst()
  return numDeletedRows > 0n
}

/** Notices a lost or replaced secret, which signs everyone out. Remembers the new one. */
export async function secretChanged(db: Database, secret: string) {
  const mark = createHmac('sha256', secret).update('mark').digest('base64url').slice(0, 16)
  const before = await readInstall(db, 'secret_mark')
  if (before !== mark) await writeInstall(db, 'secret_mark', mark)
  return before !== undefined && before !== mark
}

/** Whether the database answers. */
export const isReachable = (db: Database) =>
  sql`select 1`.execute(db).then(
    () => true,
    () => false,
  )
