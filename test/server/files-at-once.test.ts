// Two saves at once that both look at the same file. Each has to work out whether the file is still
// used with the other one's change in view. This needs two connections, so only a real
// PostgreSQL server (TEST_DATABASE_URL) can show it. The built-in database does one save at a time.

import { sql } from 'kysely'
import { expect, test } from 'vitest'
import { isPostgres } from '../../src/server/data/column-types.ts'
import type { Database } from '../../src/server/data/database.ts'
import { settle } from '../../src/server/data/files.ts'
import { newId } from '../../src/server/data/ids.ts'
import { setUpInstall } from './browser.ts'
import { onBothEngines } from './engines.ts'
import { upload } from './file-tools.ts'

const pause = (ms: number) => new Promise(done => setTimeout(done, ms))

async function setUp(db: Database) {
  const install = await setUpInstall(db)
  const { owner } = install
  const made = await owner.ask('POST', '/types', {
    ...{ name: 'Doc', plural: 'Docs', icon: 'star', color: 'green', private: false },
    fields: [
      { name: 'Name', kind: 'text', title: true },
      { name: 'Photos', kind: 'file', many: true },
    ],
  })
  const photos = made.json.fields[1].id as string
  const file = (await upload(install, owner, 'a.txt', 'hello')).id
  const add = async (values: object) =>
    (await owner.ask('POST', '/entries', { type: made.json.id, values })).json.id as string
  const { brand_id } = await db.selectFrom('types').select('brand_id').executeTakeFirstOrThrow()
  const row = (entry: string) => ({
    brand_id,
    entry_id: entry,
    field_id: photos,
    language: 'main',
    file_id: file,
    place: 0,
  })
  const state = async () => ({
    uses: (await db.selectFrom('file_uses').select('entry_id').where('file_id', '=', file).execute()).length,
    kept:
      (await db.selectFrom('files').select('remove_at').where('id', '=', file).executeTakeFirstOrThrow()).remove_at ===
      null,
  })
  return { add, file, row, state, owner, type: made.json.id as string }
}

/**
 * Two saves, each with its change written before either one works out what is still used.
 * The first works it out while the other is still open. The second then does too, and if the file
 * is held it has to wait until the first ends, so the first ends after a short wait.
 */
async function atOnce(db: Database, file: string, first: (save: Database) => Promise<void>, second: typeof first) {
  let writes = 0
  let bothWritten!: () => void
  const written = new Promise<void>(done => (bothWritten = done))
  const wrote = () => ++writes === 2 && bothWritten()
  let firstSettled!: () => void
  const settled = new Promise<void>(done => (firstSettled = done))
  let firstMayEnd!: () => void
  const mayEnd = new Promise<void>(done => (firstMayEnd = done))
  await Promise.all([
    db.transaction().execute(async save => {
      await first(save)
      wrote()
      await written
      await settle(save, [file], { by: undefined })
      firstSettled()
      await mayEnd
    }),
    db.transaction().execute(async save => {
      await second(save)
      wrote()
      await written
      await settled
      const working = settle(save, [file], { by: undefined })
      await Promise.race([working, pause(300)])
      firstMayEnd()
      await working
    }),
  ])
}

onBothEngines('files used at once', db => {
  // Only a server has more than one connection.
  const server = () => Boolean(process.env.TEST_DATABASE_URL) && isPostgres(db())

  test('stay kept when one save takes a file out of an entry and another puts it into one', async ctx => {
    if (!server()) return ctx.skip()
    const { add, file, row, state } = await setUp(db())
    const [a, b] = [await add({ name: 'A', photos: [file] }), await add({ name: 'B' })]
    expect(await state()).toEqual({ uses: 1, kept: true })
    await atOnce(
      db(),
      file,
      async save => void (await save.deleteFrom('file_uses').where('entry_id', '=', a).execute()),
      async save => void (await save.insertInto('file_uses').values(row(b)).execute()),
    )
    expect(await state()).toEqual({ uses: 1, kept: true })
  })

  test('are put up for removal when two saves take the last two uses away', async ctx => {
    if (!server()) return ctx.skip()
    const { add, file, state } = await setUp(db())
    const [a, b] = [await add({ name: 'A', photos: [file] }), await add({ name: 'B', photos: [file] })]
    expect(await state()).toEqual({ uses: 2, kept: true })
    await atOnce(
      db(),
      file,
      async save => void (await save.deleteFrom('file_uses').where('entry_id', '=', a).execute()),
      async save => void (await save.deleteFrom('file_uses').where('entry_id', '=', b).execute()),
    )
    expect(await state()).toEqual({ uses: 0, kept: false })
  })

  test('that someone else deletes for good after they are checked are refused like any file that is not there', async ctx => {
    if (!server()) return ctx.skip()
    const { file, owner, type } = await setUp(db())
    const refusedFor = async (id: string) => {
      const { status, json } = await owner.ask('POST', '/entries', { type, values: { name: 'A', photos: [id] } })
      return { status, json }
    }
    const never = await refusedFor(newId())
    expect(never.status).toBeLessThan(500)
    expect(never.status).toBeGreaterThanOrEqual(400)

    // Another save holds the file. Attaching it has to wait for that, after it has checked the file.
    const { promise: held, resolve: hold } = Promise.withResolvers<void>()
    const { promise: ended, resolve: end } = Promise.withResolvers<void>()
    const other = db()
      .transaction()
      .execute(async save => {
        await sql`select id from files where id = ${file} for update`.execute(save)
        hold()
        await ended
        await save.deleteFrom('files').where('id', '=', file).execute()
      })
    await held
    const attaching = refusedFor(file)
    // Waiting on the file, so it was found there.
    for (let i = 0; i < 200; i++) {
      const { rows } = await sql`select 1 from pg_stat_activity where wait_event_type = 'Lock'`.execute(db())
      if (rows.length) break
      await pause(10)
    }
    end()
    await other
    expect(await attaching).toEqual(never)
    expect(await db().selectFrom('file_uses').select('file_id').execute()).toEqual([])
  })
})
