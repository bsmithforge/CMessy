// Who has an entry open right now. Kept in memory, and gone after a short while.

import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { startingAccess } from '../../src/shared/access.ts'
import { type Browser, openBrowser, password, setUpInstall } from './browser.ts'
import { onBothEngines } from './engines.ts'
import { edit, make, makeType } from './history-tools.ts'

const { editor, viewer } = startingAccess

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-17T10:00:00Z') })
})
afterEach(() => {
  vi.useRealTimers()
})

const open = (who: Browser, entry: { id: string }) => who.ask('POST', `/entries/${entry.id}/open`)
const leave = (who: Browser, entry: { id: string }) => who.ask('DELETE', `/entries/${entry.id}/open`)
const others = async (who: Browser, entry: { id: string }) =>
  (await open(who, entry)).json.others.map((each: { name: string }) => each.name)
const wait = (seconds: number) => vi.setSystemTime(Date.now() + seconds * 1000)

async function world(db: Parameters<Parameters<typeof onBothEngines>[1]>[0]) {
  const { owner: sam, add, app, tools } = await setUpInstall(db())
  const fields = [{ name: 'Name', kind: 'text', title: true }]
  const goats = await makeType(sam, { name: 'Goat', plural: 'Goats', fields })
  const vault = await makeType(sam, { name: 'Vault', plural: 'Vaults', private: true, fields })
  const ed = await add('Ed', editor)
  const jo = await add('Jo', editor)
  const vi = await add('Vi', viewer)
  return { app, tools, sam, ed, jo, vi, entry: await make(sam, goats, {}), vault, goats }
}

onBothEngines('opening an entry', db => {
  test('lists the others but never yourself, also from a second browser', async () => {
    const { app, ed, jo, entry } = await world(db)
    expect(await others(ed, entry)).toEqual([])
    expect(await others(ed, entry)).toEqual([])
    expect(await others(jo, entry)).toEqual(['Ed'])
    expect(await others(ed, entry)).toEqual(['Jo'])

    const again = openBrowser(app)
    await again.ask('POST', '/session', { email: ed.email, password })
    expect(await others(again, entry)).toEqual(['Jo'])
    expect(await others(jo, entry)).toEqual(['Ed'])
  })

  test('stops counting someone after 50 seconds without a sign of life, and at once after leaving', async () => {
    const { ed, jo, vi, entry } = await world(db)
    await open(jo, entry)
    wait(49)
    expect(await others(ed, entry)).toEqual(['Jo'])
    wait(49)
    // Ed came by again, but Jo did not.
    expect(await others(vi, entry)).toEqual(['Ed'])
    wait(51)
    expect(await others(vi, entry)).toEqual([])
    expect((await leave(vi, entry)).status).toBe(204)
    expect(await others(jo, entry)).toEqual([])
    await open(ed, entry)
    expect(await others(jo, entry)).toEqual(['Ed'])
    await leave(ed, entry)
    expect(await others(jo, entry)).toEqual([])
  })

  test('gives a marker that changes when someone changes the entry', async () => {
    const { ed, jo, entry } = await world(db)
    const before = (await open(ed, entry)).json.marker
    expect((await open(jo, entry)).json.marker).toBe(before)
    await edit(jo, entry, { name: 'Changed' })
    const after = (await open(ed, entry)).json.marker
    expect(after).not.toBe(before)
    expect(after).toBe((await ed.ask('GET', `/entries/${entry.id}`)).json.marker)
  })

  test('says "not found" for what someone cannot see, like fetching it does', async () => {
    const { sam, ed, vi, goats, vault, entry } = await world(db)
    const secret = await make(sam, vault, {})
    const trashed = await make(sam, goats, { name: 'Trashed' })
    await sam.ask('DELETE', `/entries/${trashed.id}`)
    const missing = { id: 'nothing-here' }

    for (const [who, one] of [
      ...[
        [ed, secret],
        [vi, secret],
        [vi, trashed],
        [ed, missing],
      ],
    ] as const) {
      const fetched = await who.ask('GET', `/entries/${one.id}`)
      const opened = await open(who, one)
      expect([fetched.status, opened.status]).toEqual([404, 404])
      expect(opened.json).toEqual(fetched.json)
    }
    // Those who may edit see the trash.
    expect((await open(ed, trashed)).status).toBe(200)
    expect((await open(vi, entry)).status).toBe(200)
  })

  test('says nothing about an entry that someone cannot see when they leave it, and leaves the others there', async () => {
    const { sam, ed, vault, tools } = await world(db)
    const secret = await make(sam, vault, {})
    await open(sam, secret)
    const asked = await Promise.all([leave(ed, secret), leave(ed, { id: 'nothing-here' })])
    expect(asked.map(each => [each.status, each.json])).toEqual([
      [204, undefined],
      [204, undefined],
    ])
    expect(tools.openings.get(secret.id)).toHaveLength(1)
    await leave(sam, secret)
    expect(tools.openings.has(secret.id)).toBe(false)
  })
})
