// Runs the same tests on both database engines, each time with a fresh database.

import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { PGlite } from '@electric-sql/pglite'
import { type Dialect, PGliteDialect, PostgresDialect, sql } from 'kysely'
import pg from 'pg'
import { afterAll, beforeAll, beforeEach, describe } from 'vitest'
import { connect, type Database, update } from '../../src/server/data/database.ts'
import { NodeSqliteDialect } from '../../src/server/data/sqlite.ts'

/** A real PostgreSQL server, used when its address is given. CI does. */
const server = process.env.TEST_DATABASE_URL

async function openPostgres(): Promise<{ dialect: Dialect; done: () => Promise<void> }> {
  if (!server) return { dialect: new PGliteDialect({ pglite: new PGlite() }), done: async () => {} }
  const name = `test_${randomUUID().replaceAll('-', '')}`
  const ask = async (question: string) => {
    const client = new pg.Client(server)
    await client.connect()
    await client.query(question)
    await client.end()
  }
  await ask(`create database ${name}`)
  const address = new URL(server)
  address.pathname = name
  // PostgreSQL would compile long queries first, which takes longer than running them does.
  const options = '-c jit=off'
  return {
    dialect: new PostgresDialect({ pool: new pg.Pool({ connectionString: address.href, options }) }),
    done: () => ask(`drop database ${name}`),
  }
}

export function onBothEngines(name: string, tests: (db: () => Database) => void) {
  describe(`${name} (SQLite)`, () => {
    let db: Database
    beforeEach(async () => {
      db = connect(new NodeSqliteDialect(new DatabaseSync(':memory:')))
      await update(db)
      return () => db.destroy()
    })
    tests(() => db)
  })

  describe(`${name} (PostgreSQL)`, () => {
    let db: Database, done: () => Promise<void>
    beforeAll(async () => {
      const opened = await openPostgres()
      db = connect(opened.dialect)
      done = opened.done
    }, 60_000)
    beforeEach(async () => {
      await sql`drop schema public cascade`.execute(db)
      await sql`create schema public`.execute(db)
      await update(db)
    })
    afterAll(async () => {
      await db.destroy()
      await done()
    })
    tests(() => db)
  })
}
