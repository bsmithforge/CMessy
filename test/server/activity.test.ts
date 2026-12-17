// Who did what: everyone gets what is about things they can see, and nothing that says more.

import { expect, test } from 'vitest'
import { startingAccess } from '../../src/shared/access.ts'
import type { ActivityItem } from '../../src/shared/activity.ts'
import { type Browser, setUpInstall } from './browser.ts'
import { onBothEngines } from './engines.ts'
import { upload } from './file-tools.ts'
import { edit, make, makeType } from './history-tools.ts'

const { editor, viewer } = startingAccess

/** The whole feed of someone, or the part that a question asks for. */
async function feed(who: Browser, query = ''): Promise<ActivityItem[]> {
  const { status, json, codes } = await who.ask('GET', `/activity?limit=100${query}`)
  if (status !== 200) throw new Error(`No activity: ${status} ${codes}`)
  return json.items
}
const actions = async (who: Browser, query = '') => (await feed(who, query)).map(each => each.action)
const titles = async (who: Browser, action: string) =>
  (await feed(who)).flatMap(each => (each.action === action ? (each.entry?.title ?? '(gone)') : []))

const trash = (who: Browser, entry: { id: string }) => who.ask('DELETE', `/entries/${entry.id}`)

async function world(db: Parameters<Parameters<typeof onBothEngines>[1]>[0]) {
  const { owner: sam, add, app } = await setUpInstall(db())
  const fields = [{ name: 'Name', kind: 'text', title: true }]
  const goats = await makeType(sam, { name: 'Goat', plural: 'Goats', fields })
  const vault = await makeType(sam, { name: 'Vault', plural: 'Vaults', private: true, fields })
  const people = {
    ed: await add('Ed', editor),
    jo: await add('Jo', editor),
    vi: await add('Vi', viewer),
    boss: await add('Boss', { ...editor, permissions: ['purge'] }),
    keeper: await add('Keeper', { ...editor, types: { [vault.id]: 'edit' } }),
    pat: await add('Pat', { ...editor, permissions: ['people'] }),
    sue: await add('Sue', { ...editor, permissions: ['settings'] }),
    blind: await add('Blind', { ...editor, types: { [goats.id]: 'none' } }),
  }
  return { ...people, app, sam, goats, vault }
}

onBothEngines('activity', db => {
  test('is only what a person can see of entries, and the trash only for those who may edit', async () => {
    const w = await world(db)
    const { ed, vi, sam, goats } = w
    await make(ed, goats, { name: 'Kept' })
    const gone = await make(ed, goats, { name: 'Gone' })
    await trash(ed, gone)

    expect(await titles(vi, 'entry_added')).toEqual(['Kept'])
    expect(await actions(vi, '&about=entries')).toEqual(['entry_added'])
    expect(await titles(ed, 'entry_trashed')).toEqual(['Gone'])
    expect(await titles(sam, 'entry_added')).toEqual(['Gone', 'Kept'])

    // What comes out of the trash is news again.
    await ed.ask('POST', `/entries/${gone.id}/restore`)
    expect((await titles(vi, 'entry_added')).sort()).toEqual(['Gone', 'Kept'])
    expect(await actions(vi)).toContain('entry_restored')
  })

  test('tells only those who may edit what was taken out of a log', async () => {
    const { ed, vi, goats } = await world(db)
    const entry = await make(ed, goats, {})
    const note = (await ed.ask('POST', `/entries/${entry.id}/log`, { text: 'Hello' })).json
    const logged = async () => (await actions(vi)).filter(each => each.startsWith('log_'))
    await ed.ask('DELETE', `/entries/${entry.id}/log/${note.id}`)
    expect(await logged(), 'not even that it was ever there').toEqual([])
    await ed.ask('POST', `/entries/${entry.id}/log/${note.id}/restore`)
    expect(await actions(ed)).toEqual(expect.arrayContaining(['log_removed', 'log_restored']))
    expect(await logged()).toEqual(['log_added'])
  })

  test('shows types to whoever sees the type, and never what happened to the others', async () => {
    const { sam, vi, keeper, blind, goats, vault } = await world(db)
    const types = async (who: Browser) => (await feed(who, '&about=types')).map(each => each.type)
    expect(await types(vi)).toEqual([goats.id])
    expect(await types(blind)).toEqual([])
    expect(await types(keeper)).toEqual([vault.id, goats.id])

    // Nothing at all changes for someone who can't see a type, whatever happens to it.
    const before = await feed(vi)
    const secret = await make(sam, vault, { name: 'Secret' })
    await sam.ask('PATCH', `/types/${vault.id}`, { marker: vault.marker, name: 'Safe' })
    await sam.ask('PATCH', `/entries/${secret.id}`, { marker: secret.marker, values: { name: 'Secret 2' } })
    await trash(sam, secret)
    await sam.ask('POST', `/entries/${secret.id}/delete-for-good`)
    expect(await feed(vi)).toEqual(before)
    expect(JSON.stringify(await feed(vi))).not.toContain(vault.id)
    expect(JSON.stringify(await feed(vi))).not.toContain(secret.id)
    // Those who can see it hear of all of it.
    expect(await actions(keeper)).toEqual(expect.arrayContaining(['type_changed', 'entry_deleted']))
  })

  test('gives people only to those who may change people, and settings to those who may change settings', async () => {
    const { sam, ed, pat, sue } = await world(db)
    const marker = (await sam.ask('GET', '/brand')).json.marker
    await sam.ask('PATCH', '/brand', { marker, name: 'Elsewhere' })

    const people = ['joined', 'invited'] as const
    for (const each of [sam, pat])
      expect(await actions(each, '&about=people')).toEqual(expect.arrayContaining([...people]))
    for (const each of [ed, sue]) expect(await actions(each, '&about=people')).toEqual([])
    for (const each of [sam, sue]) {
      const [item] = await feed(each, '&about=settings')
      expect(item).toMatchObject({ action: 'settings_changed', changed: ['name'], by: { name: 'Sam' } })
    }
    for (const each of [ed, pat]) expect(await feed(each, '&about=settings')).toEqual([])
  })

  test('tells that something was deleted for good only to those who see every type', async () => {
    const { sam, keeper, boss, ed, goats } = await world(db)
    const entry = await make(sam, goats, { name: 'Doomed' })
    await trash(sam, entry)
    await sam.ask('POST', `/entries/${entry.id}/delete-for-good`)
    for (const each of [sam, keeper]) {
      const [item] = await feed(each, '&about=entries')
      expect(item).toMatchObject({ action: 'entry_deleted', type: goats.id })
      expect(item).not.toHaveProperty('entry')
    }
    for (const each of [boss, ed]) expect(await actions(each)).not.toContain('entry_deleted')
  })

  test('leaves out saved views and files', async () => {
    const w = await world(db)
    const { ed, sam, goats } = w
    await ed.ask('POST', '/views', { type: goats.id, name: 'Mine' })
    await upload(w, ed, 'a.txt', 'hello')
    expect((await actions(sam)).filter(each => /^(view|file)_/.test(each))).toEqual([])
    expect(await actions(sam, '&about=entries')).toEqual([])
  })

  test('can be narrowed to a subject or a person', async () => {
    const { ed, jo, sam, goats } = await world(db)
    await make(ed, goats, { name: 'Ed made' })
    await make(jo, goats, { name: 'Jo made' })
    expect(await titles(sam, 'entry_added')).toEqual(['Jo made', 'Ed made'])
    const byEd = await feed(sam, `&by=${ed.id}`)
    expect(byEd.length).toBeGreaterThan(0)
    expect(byEd.every(each => each.by?.id === ed.id)).toBe(true)
    expect((await feed(sam, `&by=${ed.id}&about=entries`)).map(each => each.entry?.title)).toEqual(['Ed made'])
    expect(await feed(sam, `&about=types&by=${ed.id}`)).toEqual([])
    expect((await sam.ask('GET', '/activity?about=files')).status).toBe(400)
  })

  test('goes through pages without skipping or repeating, newest first, while more arrives', async () => {
    const w = await world(db)
    const { ed, sam, goats } = w
    for (let i = 0; i < 7; i++) await make(ed, goats, { name: `Goat ${i}` })
    const all = await feed(sam, '&about=entries')
    expect(all.map(each => each.entry?.title)).toEqual([6, 5, 4, 3, 2, 1, 0].map(i => `Goat ${i}`))
    expect(all.map(each => each.at)).toEqual([...all.map(each => each.at)].sort().reverse())

    const seen: string[] = []
    let after = ''
    for (let page = 0; ; page++) {
      const { json } = await sam.ask('GET', `/activity?about=entries&limit=3&after=${after}`)
      expect(json.items.length).toBeLessThanOrEqual(3)
      seen.push(...json.items.map((each: ActivityItem) => each.id))
      if (page === 0) await make(ed, goats, { name: 'Late' })
      if (!json.next) break
      after = json.next
    }
    expect(seen).toEqual(all.map(each => each.id))
  })

  test('names an entry as it is now', async () => {
    const { ed, sam, goats } = await world(db)
    const entry = await make(ed, goats, { name: 'Before' })
    await edit(ed, entry, { name: 'After' })
    expect(await titles(sam, 'entry_added')).toEqual(['After'])
  })
})
