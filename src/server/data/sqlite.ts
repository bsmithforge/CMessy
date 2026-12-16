// The built-in database. Everything that depends on Node's own SQLite module is here,
// so another driver could take its place.

import { backup, DatabaseSync, type SQLInputValue } from 'node:sqlite'
import { SqliteAdapter, type SqliteDatabase, SqliteDialect } from 'kysely'
import { CannotRun } from '../problem.ts'

export function openSqlite(file: string): DatabaseSync {
  const database = new DatabaseSync(file, { timeout: 5000 })
  try {
    checkDamage(database)
    // FULL waits for the disk, so something reported as saved is still there after a power cut.
    // Without secure_delete, what was deleted stays readable in the file until its space is used again.
    database.exec(
      'PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA foreign_keys = ON; PRAGMA secure_delete = ON',
    )
  } catch (error) {
    database.close()
    throw error
  }
  return database
}

function checkDamage(database: DatabaseSync) {
  let result: unknown
  try {
    result = database.prepare('PRAGMA quick_check(1)').get()?.quick_check
  } catch (error) {
    result = (error as Error).message
  }
  if (result !== 'ok')
    throw new CannotRun(
      `The database is damaged (${result}).\nNothing was changed. Restore a backup, or ask for help before trying anything else.`,
    )
}

/** Makes a complete copy of a database that another process may be using. */
export async function copySqliteFile(from: string, to: string) {
  const database = new DatabaseSync(from, { timeout: 5000 })
  try {
    await copySqlite(database, to)
  } finally {
    database.close()
  }
}

/** Makes a complete copy and checks it. */
export async function copySqlite(from: DatabaseSync, to: string) {
  // All in one go. In smaller steps, every save in between would make it start again.
  await backup(from, to, { rate: 2 ** 31 - 1 })
  const copy = new DatabaseSync(to)
  try {
    checkDamage(copy)
  } finally {
    copy.close()
  }
}

/** Claims a file for as long as this process runs, however it ends. Returns a way to let go. */
export function claimFile(file: string, waitFor: number): (() => void) | undefined {
  const claim = new DatabaseSync(file, { timeout: waitFor })
  try {
    claim.exec('BEGIN EXCLUSIVE')
    return () => claim.close()
  } catch {
    claim.close()
    return undefined
  }
}

/** Runs each update in full or not at all. SQLite can do this, but Kysely leaves it off. */
class Adapter extends SqliteAdapter {
  override get supportsTransactionalDdl() {
    return true
  }
}

export class NodeSqliteDialect extends SqliteDialect {
  constructor(database: DatabaseSync) {
    const shape: SqliteDatabase = {
      close: () => database.close(),
      prepare(sql) {
        // Taking the right to write at once avoids failing halfway if a command, such as
        // reset-password, writes at the same time.
        const statement = database.prepare(sql === 'begin' ? 'begin immediate' : sql)
        const list = (values: readonly unknown[]) => values as SQLInputValue[]
        return {
          reader: statement.columns().length > 0,
          all: values => statement.all(...list(values)),
          run: values => statement.run(...list(values)),
          iterate: values => statement.iterate(...list(values)),
        }
      },
    }
    super({ database: shape })
  }

  override createAdapter() {
    return new Adapter()
  }
}
