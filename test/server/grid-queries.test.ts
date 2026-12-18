// The grid of an entry takes the same number of queries for one channel as for many.

import { DatabaseSync } from 'node:sqlite'
import { expect, test } from 'vitest'
import { connect, update } from '../../src/server/data/database.ts'
import { NodeSqliteDialect } from '../../src/server/data/sqlite.ts'
import { changeType, makeChannel, setUp } from './channels-tools.ts'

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

test('GET /entries/:id/releases and PATCH of a cell do not depend on the channels or cells', async () => {
  const sqlite = new Counting(':memory:')
  const db = connect(new NodeSqliteDialect(sqlite))
  await update(db)
  const world = await setUp(db)
  const { owner, type, make, plan, blog } = world
  const entry = await make()
  const count = async (run: () => Promise<{ status: number }>) => {
    sqlite.asked = []
    expect((await run()).status).toBe(200)
    return sqlite.asked.filter(each => !/^(begin|commit|rollback)/i.test(each)).length
  }
  const grid = () => count(() => world.grid(owner, entry.id))
  const change = (language: string, channel: string, marker: number) =>
    count(() => plan(owner, entry.id, language, channel, { hold: true }, marker))
  const fewGrid = await grid()
  const fewChange = await change('en', blog.id, 0)

  const channels = [{ id: blog.id }]
  for (let i = 0; i < 20; i++) channels.push({ id: (await makeChannel(owner, { name: `More ${i}` })).id })
  await changeType(owner, type.id, { channels: channels.map(each => ({ ...each, since: null })) })
  for (const each of channels.slice(1, 15)) {
    await plan(owner, entry.id, 'en', each.id, { hold: true }, 0)
    await plan(owner, entry.id, 'fr', each.id, { planned: '2026-12-24' }, 0)
  }
  expect((await world.gridOf(owner, entry.id)).releases).toHaveLength(29)
  expect(await grid()).toBe(fewGrid)
  expect(await change('en', channels[3]!.id, 1)).toBeLessThanOrEqual(fewChange + 1)
  console.info(JSON.stringify({ fewGrid, fewChange }))
})
