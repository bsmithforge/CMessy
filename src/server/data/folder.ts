// The data folder holds everything: the database, uploads, the secret and backups.

import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { CannotRun, say } from '../problem.ts'
import { refreshCopies } from './copies.ts'
import { checkVersion, connect, type Database, update } from './database.ts'
import { claimFile, copySqlite, NodeSqliteDialect, openSqlite } from './sqlite.ts'
import { folderStorage, type Storage } from './storage.ts'
import { folderThemes, type Themes } from './themes.ts'

export const places = (folder: string) => ({
  database: join(folder, 'database.db'),
  files: join(folder, 'files'),
  /** What is still arriving. Apart from the files, so that a backup never copies half of one. */
  uploads: join(folder, 'uploads'),
  secret: join(folder, 'secret'),
  backups: join(folder, 'backups'),
  themes: join(folder, 'themes'),
  lock: join(folder, 'running.lock'),
})

export interface OpenFolder {
  db: Database
  files: Storage
  themes: Themes
  secret: string
  close(): Promise<void>
}

/** Opens the data folder for the app, updating the database if this version needs it. */
export async function openFolder(folder: string, secret = ''): Promise<OpenFolder> {
  const letGo = claimFolder(folder, 10_000)
  let raw: DatabaseSync | undefined
  try {
    const place = places(folder)
    refuseMissingDatabase(folder)
    raw = openSqlite(place.database)
    const db = connect(new NodeSqliteDialect(raw))
    const version = await checkVersion(db)
    if (version === 'old') await copyBeforeUpdate(raw, place.backups)
    if (version !== 'current') await update(db)
    await refreshCopies(db)
    for (const each of [place.files, place.backups, place.themes]) mkdirSync(each, { recursive: true })
    return {
      db,
      files: folderStorage(place),
      themes: folderThemes(place.themes),
      secret: secret || ownSecret(place.secret),
      async close() {
        await db.destroy()
        letGo()
      },
    }
  } catch (error) {
    if (raw?.isOpen) raw.close()
    letGo()
    throw error
  }
}

/** Opens the database for a command, also while the app is running. */
export async function openBeside(folder: string): Promise<Database> {
  const { database } = places(folder)
  if (!existsSync(database)) throw new CannotRun(`There is no PocketOrganizer database in ${folder}.`)
  const db = connect(new NodeSqliteDialect(openSqlite(database)))
  if ((await checkVersion(db)) === 'current') return db
  await db.destroy()
  throw new CannotRun('The database is from an older version. Start PocketOrganizer once, so that it can be updated.')
}

/** Makes sure only one copy of PocketOrganizer uses the folder. Waits a moment for an old one to finish. */
export function claimFolder(folder: string, waitFor = 0) {
  let letGo: (() => void) | undefined
  try {
    mkdirSync(folder, { recursive: true, mode: 0o700 })
    writeFileSync(join(folder, '.writable'), '')
    rmSync(join(folder, '.writable'))
    letGo = claimFile(places(folder).lock, waitFor)
  } catch (error) {
    throw new CannotRun(`PocketOrganizer can't write to its data folder, ${folder} (${(error as Error).message}).`)
  }
  if (!letGo) throw new CannotRun(`PocketOrganizer is already running with the data folder ${folder}. Stop it first.`)
  return letGo
}

/** An install whose database has gone must not quietly start again with an empty one. */
function refuseMissingDatabase(folder: string) {
  const { database, files, secret } = places(folder)
  if (existsSync(database) && statSync(database).size > 0) return
  const left = [`${database}-wal`, `${database}-shm`, secret]
    .filter(each => existsSync(each))
    .concat(existsSync(files) && readdirSync(files).length ? [files] : [])
  if (left.length)
    throw new CannotRun(
      `The database is missing or empty, but other parts of an install are still there:\n${left.map(each => `  - ${each}`).join('\n')}\nPut back ${database} or restore a backup. To start again from nothing, use an empty data folder.`,
    )
}

async function copyBeforeUpdate(raw: DatabaseSync, backups: string) {
  mkdirSync(backups, { recursive: true })
  const copy = newName(backups, 'before-update-', '.db')
  await copySqlite(raw, copy)
  say(`Saved a copy of the database before updating it: ${copy}`)
  const copies = readdirSync(backups)
    .filter(name => name.startsWith('before-update-'))
    .sort()
  for (const old of copies.slice(0, -3)) rmSync(join(backups, old))
}

function ownSecret(file: string) {
  if (!existsSync(file)) writeFileSync(file, randomBytes(32).toString('base64url'), { mode: 0o600 })
  return readFileSync(file, 'utf8').trim()
}

/** A new name in a folder, made from the time, such as 2026-12-15-193012. Never one that is taken. */
export function newName(folder: string, start = '', end = '') {
  const time = new Date().toISOString().slice(0, 19).replace('T', '-').replaceAll(':', '')
  for (let copy = 1; ; copy++) {
    const name = join(folder, `${start}${time}${copy > 1 ? `-${copy}` : ''}`)
    if (!existsSync(name + end)) return name + end
  }
}

/** True when the folder would vanish with its container, because no disk is attached there. */
export function looksTemporary(folder: string, mounts = readMounts()) {
  const under = mounts
    .map(line => line.split(' '))
    .filter(([, , , , at]) => at === '/' || folder === at || folder.startsWith(`${at}/`))
    .sort((a, b) => b[4]!.length - a[4]!.length)[0]
  const kind = under?.[under.indexOf('-') + 1]
  return kind === 'overlay' || kind === 'tmpfs'
}

function readMounts() {
  const list = '/proc/self/mountinfo'
  return existsSync(list) ? readFileSync(list, 'utf8').trim().split('\n') : []
}
