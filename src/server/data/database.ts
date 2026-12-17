// Talks to either database through one set of queries, and keeps saves whole.

import { AsyncLocalStorage } from 'node:async_hooks'
import { type Dialect, Kysely, type KyselyPlugin, type Transaction } from 'kysely'
import { Migrator } from 'kysely/migration'
import { CannotRun } from '../problem.ts'
import { migrations } from './migrations/index.ts'
import type { Tables } from './tables.ts'

export type Database = Kysely<Tables>

const openSave = new AsyncLocalStorage<Transaction<Tables>>()

/**
 * PostgreSQL does several saves at once, and stops one that another got in the way of: something it
 * points at is gone, something like it was just added, or both waited for each other.
 */
const inTheWay = ['23503', '23505', '40P01']
const mostTries = 3

/**
 * Runs some work as one save. If any part fails, none of it happened.
 * A save inside another joins it, so actions can be combined freely. The work can run again if another
 * save got in its way, and then sees what that one did. So it may only change the database.
 */
export async function save<T>(db: Database, work: (db: Database) => Promise<T>): Promise<T> {
  const open = openSave.getStore()
  if (open) return work(open)
  for (let tries = 1; ; tries++)
    try {
      return await db.transaction().execute(opened => {
        const inside = opened.withoutPlugins()
        return openSave.run(inside, () => work(inside))
      })
    } catch (error) {
      const { code } = Object(error) as { code?: string }
      if (tries === mostTries || !code || !inTheWay.includes(code)) throw error
    }
}

/**
 * There is one connection, and a save holds it until it ends. A query made around the save
 * would wait for ever, so it fails at once instead.
 */
const noQueriesAroundSave: KyselyPlugin = {
  transformQuery({ node }) {
    if (openSave.getStore())
      throw new Error('This query is inside a save, so it must use the database handle that the save was given.')
    return node
  },
  transformResult: async ({ result }) => result,
}

export const connect = (dialect: Dialect): Database => new Kysely<Tables>({ dialect, plugins: [noQueriesAroundSave] })

const migrator = (db: Database) => new Migrator({ db, provider: { getMigrations: async () => migrations } })

/** Finds out whether the database needs updating. Refuses one that a newer PocketOrganizer has changed. */
export async function checkVersion(db: Database): Promise<'new' | 'old' | 'current'> {
  const tables = await db.introspection.getTables({ withInternalKyselyTables: true })
  if (!tables.some(table => table.name === 'kysely_migration')) return 'new'
  const done = await db
    .withTables<{ kysely_migration: { name: string } }>()
    .selectFrom('kysely_migration')
    .select('name')
    .execute()
  if (done.some(({ name }) => !(name in migrations)))
    throw new CannotRun(
      'This database was made by a newer version of PocketOrganizer.\nNothing was changed. Start the newer version again, or restore a backup made before it.',
    )
  return done.length < Object.keys(migrations).length ? 'old' : 'current'
}

export async function update(db: Database) {
  const { error } = await migrator(db).migrateToLatest()
  if (error) throw error
}
