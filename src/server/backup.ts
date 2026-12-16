// A backup is a folder with the same layout as the data folder, so restoring one is
// little more than putting it back.

import { constants, cpSync, existsSync, mkdirSync, renameSync, rmSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { checkVersion, connect } from './data/database.ts'
import { claimFolder, newName, places } from './data/folder.ts'
import { copySqliteFile, NodeSqliteDialect, openSqlite } from './data/sqlite.ts'
import { CannotRun } from './problem.ts'

/** Copies whole folders, sharing the space on disks that can. */
const copy = (from: string, to: string) => cpSync(from, to, { recursive: true, mode: constants.COPYFILE_FICLONE })

/** Backs up everything, also while the app is running. Returns the new folder. */
export async function makeBackup(folder: string): Promise<string> {
  const place = places(folder)
  if (!existsSync(place.database)) throw new CannotRun(`There is no PocketOrganizer database in ${folder}.`)
  mkdirSync(place.backups, { recursive: true })
  const done = newName(place.backups)
  const partial = `${done}.partial`
  mkdirSync(partial)
  try {
    // The database goes first. Files are added before the entries that use them, so none can be missing.
    await copySqliteFile(place.database, places(partial).database)
    for (const part of ['files', 'secret'] as const)
      if (existsSync(place[part])) copy(place[part], places(partial)[part])
    renameSync(partial, done)
  } catch (error) {
    rmSync(partial, { recursive: true, force: true })
    throw error
  }
  return done
}

/**
 * Puts a backup in place of what is there now, which is set aside rather than deleted.
 * Returns where the replaced data went, if there was any.
 */
export async function restoreBackup(folder: string, name: string): Promise<string | undefined> {
  const place = places(folder)
  const from = [resolve(place.backups, name), resolve(name)].find(each => existsSync(each))
  if (!from) throw new CannotRun(`There is no backup at ${name}.`)
  const databaseOnly = statSync(from).isFile()
  const source = databaseOnly ? from : places(from).database
  if (!existsSync(source)) throw new CannotRun(`${from} isn't a PocketOrganizer backup. It has no database.db.`)

  const letGo = claimFolder(folder)
  const ready = join(folder, 'restoring')
  try {
    // Copy first and check the copy, so a bad backup never replaces anything.
    rmSync(ready, { recursive: true, force: true })
    mkdirSync(ready)
    const copied = places(ready)
    for (const end of ['', '-wal']) if (existsSync(source + end)) copy(source + end, copied.database + end)
    const db = connect(new NodeSqliteDialect(openSqlite(copied.database)))
    try {
      if ((await checkVersion(db)) === 'new')
        throw new CannotRun(`${from} isn't a PocketOrganizer backup. Its database is empty.`)
    } finally {
      await db.destroy()
    }
    if (!databaseOnly)
      for (const part of ['files', 'secret'] as const)
        if (existsSync(places(from)[part])) copy(places(from)[part], copied[part])

    const parts = ['database.db', 'database.db-wal', 'database.db-shm', ...(databaseOnly ? [] : ['files', 'secret'])]
    const aside = newName(place.backups, 'replaced-')
    const old = parts.filter(part => existsSync(join(folder, part)))
    if (old.length) mkdirSync(aside, { recursive: true })
    for (const part of old) renameSync(join(folder, part), join(aside, part))
    for (const part of parts) if (existsSync(join(ready, part))) renameSync(join(ready, part), join(folder, part))
    return old.length ? aside : undefined
  } finally {
    rmSync(ready, { recursive: true, force: true })
    letGo()
  }
}
