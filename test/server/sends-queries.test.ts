// The grid of an entry takes the same number of queries with one send as with many sends.

import { DatabaseSync } from 'node:sqlite'
import { expect, test } from 'vitest'
import { connect, update } from '../../src/server/data/database.ts'
import { NodeSqliteDialect } from '../../src/server/data/sqlite.ts'
import { changeType, makeChannel } from './channels-tools.ts'
import { setUp } from './sends-tools.ts'

class Counting extends DatabaseSync {
  asked: string[] = []
  override prepare(sql: string) {
    const statement = super.prepare(sql)
    for (const how of ['all', 'run', 'get', 'iterate'] as const) {
      const original = statement[how].bind(statement) as (...values: never[]) => unknown
      Object.assign(statement, {
        [how]: (...values: never[]) => {
          this.asked.push(sql)
          return original(...values)
        },
      })
    }
    return statement
  }
}

test('GET /entries/:id/releases does not depend on the number of sends, languages or channels', async () => {
  const sqlite = new Counting(':memory:')
  const db = connect(new NodeSqliteDialect(sqlite))
  await update(db)
  const world = await setUp(db)
  const { owner, article, make, write, mark, blog } = world
  expect((await owner.ask('PUT', '/languages', { languages: ['en', 'fr', 'de'], language: 'en' })).status).toBe(200)
  const ann = await make({ name: 'Ann', bio: 'Writes' }, world.author)
  const entry = await make({ name: 'Hi', code: 'C', authors: [ann.id] })
  await write(entry.id, { name: 'Salut', code: 'CF' }, 'fr')
  await write(entry.id, { name: 'Hallo', code: 'CD' }, 'de')
  const grid = async () => {
    sqlite.asked = []
    expect((await world.grid(owner, entry.id)).status).toBe(200)
    return sqlite.asked.filter(each => !/^(begin|commit|rollback)/i.test(each)).length
  }
  await mark(entry.id, 'en', blog.id)
  const few = await grid()

  const channels = [{ id: blog.id }, { id: world.social.id }]
  for (let i = 0; i < 12; i++) channels.push({ id: (await makeChannel(owner, { name: `More ${i}` })).id })
  await changeType(owner, article.id, { channels: channels.map(each => ({ ...each, since: null })) })
  for (const language of ['en', 'fr', 'de'])
    for (const channel of channels.slice(0, 8)) {
      await mark(entry.id, language, channel.id)
      await mark(entry.id, language, channel.id)
    }
  expect((await world.gridOf(owner, entry.id)).releases).toHaveLength(24)
  expect(await grid()).toBe(few)
  console.info(JSON.stringify({ few }))
})
