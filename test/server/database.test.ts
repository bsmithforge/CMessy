import { DatabaseSync } from 'node:sqlite'
import { setTimeout as pause } from 'node:timers/promises'
import { PGlite } from '@electric-sql/pglite'
import { PGliteDialect } from 'kysely'
import { Migrator } from 'kysely/migration'
import { expect, test } from 'vitest'
import { checkVersion, connect, type Database, save, update } from '../../src/server/data/database.ts'
import { migrations } from '../../src/server/data/migrations/index.ts'
import { NodeSqliteDialect } from '../../src/server/data/sqlite.ts'
import { readJson } from '../../src/server/data/tables.ts'
import { inWords } from '../../src/shared/fields/index.ts'
import type { Field } from '../../src/shared/types.ts'
import { setUpInstall } from './browser.ts'
import { onBothEngines } from './engines.ts'

const put = (db: Database, name: string, value: unknown = {}) =>
  db
    .insertInto('install_settings')
    .values({ name, value: JSON.stringify(value) })
    .execute()
const names = async (db: Database) =>
  (await db.selectFrom('install_settings').select('name').orderBy('name').execute()).map(each => each.name)

onBothEngines('saving', db => {
  test('a save that fails leaves nothing behind', async () => {
    await expect(
      save(db(), async db => {
        await put(db, 'a')
        await pause(5)
        await put(db, 'b')
        throw new Error('stop')
      }),
    ).rejects.toThrow('stop')
    expect(await names(db())).toEqual([])
  })

  test('a save inside another one joins it', async () => {
    await expect(
      save(db(), async inside => {
        await put(inside, 'a')
        await save(db(), async db => {
          await put(db, 'b')
        })
        throw new Error('stop')
      }),
    ).rejects.toThrow('stop')
    expect(await names(db())).toEqual([])
  })

  test('one save failing does not undo another at the same time', async () => {
    const fails = save(db(), async db => {
      await put(db, 'a')
      await pause(20)
      throw new Error('stop')
    })
    await pause(5)
    const works = save(db(), async db => {
      await put(db, 'b')
    })
    await expect(fails).rejects.toThrow('stop')
    await works
    expect(await names(db())).toEqual(['b'])
  })

  test('a query that goes around an open save fails at once, instead of waiting for ever', async () => {
    await expect(
      save(db(), async () => {
        await put(db(), 'a')
      }),
    ).rejects.toThrow('inside a save')
    await put(db(), 'b')
    expect(await names(db())).toEqual(['b'])
  })

  test('stored details come back as they were', async () => {
    const value = { text: '[not a list] {"nor": this}', list: [1, null, 'é'], deep: { on: true } }
    await put(db(), 'a', value)
    const { value: stored } = await db().selectFrom('install_settings').select('value').executeTakeFirstOrThrow()
    expect(readJson(stored)).toEqual(value)
  })
})

onBothEngines('updating', db => {
  test('does nothing when there is nothing to do', async () => {
    await put(db(), 'a')
    expect(await checkVersion(db())).toBe('current')
    await update(db())
    expect(await names(db())).toEqual(['a'])
  })

  test('refuses a database from a newer version', async () => {
    await db()
      .withTables<{ kysely_migration: { name: string; timestamp: string } }>()
      .insertInto('kysely_migration')
      .values({ name: '9999-future', timestamp: 'now' })
      .execute()
    await expect(checkVersion(db())).rejects.toThrow('newer version')
  })
})

test.each([
  ['SQLite', () => new NodeSqliteDialect(new DatabaseSync(':memory:'))],
  ['PostgreSQL', () => new PGliteDialect({ pglite: new PGlite() })],
])('types made before there were entries know which field is their title (%s)', async (_, dialect) => {
  const db = connect(dialect())
  await new Migrator({ db, provider: { getMigrations: async () => migrations } }).migrateTo('0003-types')
  await setUpInstall(db)
  const { brand_id, user_id } = await db.selectFrom('members').select(['brand_id', 'user_id']).executeTakeFirstOrThrow()
  const fields = [
    { id: 'f1', title: false },
    { id: 'f2', title: true },
  ]
  await db
    .withTables<{ types: Record<string, unknown> }>()
    .insertInto('types')
    .values({
      ...{ id: 't', brand_id, key: 't', name: 'T', plural: 'Ts', icon: 'star', color: 'blue', private: 0 },
      ...{ fields: JSON.stringify(fields), guidance: '', marker: 1, created_by: user_id, created_at: '2026-01-01' },
    })
    .execute()
  await update(db)
  expect(await db.selectFrom('types').select('title_field').execute()).toEqual([{ title_field: 'f2' }])
  await db.destroy()
})

onBothEngines('notes written before they were formatted text', db => {
  test('say exactly the same afterwards, also in what they said before a correction', async () => {
    const { owner } = await setUpInstall(db())
    const goat = { name: 'Goat', plural: 'Goats', icon: 'star', color: 'green', private: false }
    const fields = [
      { name: 'Name', kind: 'text', title: true },
      { name: 'Weight', kind: 'number', running: true },
    ]
    const { json: type } = await owner.ask('POST', '/types', { ...goat, fields })
    const { json: entry } = await owner.ask('POST', '/entries', { type: type.id, values: { name: 'Juniper' } })
    const log = `/entries/${entry.id}/log`
    const said = ['1. one', '*x*', 'one\ntwo', 'a\n\n- b\n\n# c', '<b>x</b> [y](z) \\ _w_', 'fine']
    const ids: string[] = []
    for (const text of said) ids.push((await owner.ask('POST', log, { text })).json.id)
    const remark = (await owner.ask('POST', log, { field: 'weight', value: 6, text: '*x* 1. one' })).json.id

    // Make it look like it did before: plain text, also in what a note said before it was corrected.
    const rows = () => db().selectFrom('log').select(['id', 'text', 'earlier']).orderBy('id').execute()
    for (const [i, id] of ids.entries())
      await db().updateTable('log').set({ text: said[i]! }).where('id', '=', id).execute()
    const earlier = [{ at: '2026-12-01T10:00:00Z', text: '1. old', links: [], by: { id: 'x', name: 'Sam' } }]
    await db()
      .updateTable('log')
      .set({ earlier: JSON.stringify(earlier) })
      .where('id', '=', ids[1]!)
      .execute()
    const migration = db().withTables<{ kysely_migration: { name: string } }>().deleteFrom('kysely_migration')
    await migration.where('name', '=', '0007-notes').execute()
    const before = await rows()
    await update(db())

    const after = await rows()
    const read = (markdown: string) => inWords(markdown, { kind: 'rich_text' } as Field, 'UTC')
    const text = (id: string) => after.find(each => each.id === id)!.text
    // Each of them reads as it did, but is not mistaken for a list, a heading or formatting.
    expect(ids.map(text).map(each => read(each))).toEqual(said)
    expect(ids.slice(0, 3).map(text)).toEqual(['1\\. one', '\\*x\\*', 'one\\\ntwo'])
    expect(read(readJson(after.find(each => each.id === ids[1])!.earlier)[0]!.text)).toBe('1. old')
    // A remark beside a value is plain text, and the same as before.
    expect(text(remark)).toBe('*x* 1. one')
    expect(after.filter(each => !ids.includes(each.id)).map(each => each.text)).toEqual(
      before.filter(each => !ids.includes(each.id)).map(each => each.text),
    )
    await update(db())
    expect(await rows()).toEqual(after)
  })
})
