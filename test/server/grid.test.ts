// The grid of an entry: what it shows, and how a cell is changed.

import { expect, test } from 'vitest'
import { changeChannel, changeType, makeChannel, setUp } from './channels-tools.ts'
import { onBothEngines } from './engines.ts'
import { makeType } from './history-tools.ts'

const pause = (ms = 15) => new Promise(done => setTimeout(done, ms))
const viewerWith = (permissions: string[]) => ({ role: 'viewer', usual: 'view', permissions, types: {} })
const editorWith = (permissions: string[]) => ({ role: 'editor', usual: 'edit', permissions, types: {} })

onBothEngines('the grid of an entry', db => {
  test('is not found for a type without Sending', async () => {
    const world = await setUp(db())
    const { owner, grid } = world
    const plain = await makeType(owner, {
      name: 'Plain',
      plural: 'Plains',
      fields: [{ name: 'N', kind: 'text', title: true }],
    })
    const entry = await world.make({ n: 'x' }, plain)
    expect((await grid(owner, entry.id)).codes).toEqual(['not_found'])
    expect((await world.plan(owner, entry.id, 'en', world.blog.id, { hold: true }, 0)).codes).toEqual(['not_found'])
    // Turning Sending on and off again shows and hides it.
    await changeType(owner, plain.id, { sending: true, channels: [{ id: world.blog.id }] })
    expect((await grid(owner, entry.id)).status).toBe(200)
    await changeType(owner, plain.id, { sending: false })
    expect((await grid(owner, entry.id)).status).toBe(404)
  })

  test('has no cells that nobody changed, and an unknown entry is not found', async () => {
    const { make, grid, owner, blog, social } = await setUp(db())
    const entry = await make()
    expect((await grid(owner, entry.id)).json).toEqual({ channels: [blog.id, social.id], releases: [] })
    expect((await grid(owner, 'nothing')).codes).toEqual(['not_found'])
  })

  test('has a row for each language of the place only with Languages', async () => {
    const world = await setUp(db())
    const { owner, blog, make, plan, type } = world
    await owner.ask('PUT', '/languages', { languages: ['en', 'fr', 'de'], language: 'en' })
    const entry = await make()
    expect((await plan(owner, entry.id, 'en', blog.id, { hold: true })).status).toBe(200)
    expect((await plan(owner, entry.id, 'fr', blog.id, { hold: true })).status).toBe(200)
    expect((await plan(owner, entry.id, 'de', blog.id, { hold: true })).status).toBe(200)
    expect((await world.gridOf(owner, entry.id)).releases.map(each => each.language).sort()).toEqual(['de', 'en', 'fr'])

    const single = await makeType(owner, {
      name: 'One',
      plural: 'Ones',
      sending: true,
      language: 'fr',
      channels: [{ id: blog.id }],
      fields: [{ name: 'N', kind: 'text', title: true }],
    })
    const one = await make({ n: 'x' }, single)
    expect((await plan(owner, one.id, 'fr', blog.id, { hold: true })).status).toBe(200)
    expect((await plan(owner, one.id, 'en', blog.id, { hold: true }, 0)).status).toBeGreaterThanOrEqual(400)
    expect((await world.gridOf(owner, one.id)).releases.map(each => each.language)).toEqual(['fr'])
    expect(type.language).toBe('en')
  })

  test('keeps the first language of a type under its code, also when it is not the place default', async () => {
    const world = await setUp(db())
    const { owner, blog, make } = world
    const fr = await makeType(owner, {
      name: 'Fr',
      plural: 'Frs',
      sending: true,
      languages: true,
      language: 'fr',
      channels: [{ id: blog.id }],
      fields: [{ name: 'N', kind: 'text', title: true }],
    })
    const entry = await make({ n: 'x' }, fr)
    await world.plan(owner, entry.id, 'fr', blog.id, { hold: true })
    await world.plan(owner, entry.id, 'en', blog.id, { hold: true })
    expect((await world.gridOf(owner, entry.id)).releases.map(each => each.language).sort()).toEqual(['en', 'fr'])
  })

  test('shows the channels of the type in order, and a channel added later only for newer entries', async () => {
    const { owner, blog, social, make, type, gridOf } = await setUp(db())
    const old = await make()
    const extra = await makeChannel(owner, { name: 'Print' })
    const everyone = await makeChannel(owner, { name: 'Radio' })
    await pause()
    await changeType(owner, type.id, {
      channels: [{ id: extra.id }, { id: blog.id }, { id: social.id }, { id: everyone.id, since: null }],
    })
    await pause()
    const fresh = await make({ name: 'New' })
    expect((await gridOf(owner, old.id)).channels).toEqual([blog.id, social.id, everyone.id])
    expect((await gridOf(owner, fresh.id)).channels).toEqual([extra.id, blog.id, social.id, everyone.id])
  })

  test('keeps a channel that the entry has a release for, even when the type drops it', async () => {
    const { owner, blog, social, make, type, gridOf, plan } = await setUp(db())
    const entry = await make()
    const other = await make({ name: 'Other' })
    await plan(owner, entry.id, 'en', social.id, { hold: true })
    await changeType(owner, type.id, { channels: [{ id: blog.id }] })
    expect((await gridOf(owner, entry.id)).channels).toEqual([blog.id, social.id])
    expect((await gridOf(owner, other.id)).channels).toEqual([blog.id])
  })

  test('hides removed channels, and brings them back with everything', async () => {
    const { owner, blog, social, make, gridOf, plan, cell } = await setUp(db())
    const entry = await make()
    await plan(owner, entry.id, 'en', social.id, { planned: '2026-12-20', text: 'Look' })
    await changeChannel(owner, social.id, { removed: true })
    expect(await gridOf(owner, entry.id)).toEqual({ channels: [blog.id], releases: [] })
    expect((await plan(owner, entry.id, 'en', social.id, { hold: true }, 1)).codes).toEqual(['not_found'])
    await changeChannel(owner, social.id, { removed: false })
    expect(await cell(entry.id, 'en', social.id)).toMatchObject({
      planned: { day: '2026-12-20' },
      text: 'Look',
      marker: 1,
    })
  })

  test('is not found for someone who cannot see the type', async () => {
    const { owner, type, make, add, grid, blog, plan } = await setUp(db())
    const entry = await make()
    const blind = await add('Blind', {
      role: 'editor',
      usual: 'edit',
      permissions: ['send'],
      types: { [type.id]: 'none' },
    })
    expect((await grid(blind, entry.id)).codes).toEqual(['not_found'])
    expect((await plan(blind, entry.id, 'en', blog.id, { hold: true }, 0)).codes).toEqual(['not_found'])
    const secret = await makeType(owner, {
      name: 'Secret',
      plural: 'Secrets',
      private: true,
      sending: true,
      channels: [{ id: blog.id }],
      fields: [{ name: 'N', kind: 'text', title: true }],
    })
    const hidden = await make({ n: 'x' }, secret)
    const ed = await add('Ed', editorWith(['send']))
    expect((await grid(ed, hidden.id)).codes).toEqual(['not_found'])
    expect((await plan(ed, hidden.id, 'en', blog.id, { hold: true }, 0)).codes).toEqual(['not_found'])
  })
})

onBothEngines('a cell of the grid', db => {
  test('can plan a day, and clear it with null', async () => {
    const { owner, blog, make, plan, cell } = await setUp(db())
    const entry = await make()
    const made = await plan(owner, entry.id, 'en', blog.id, { planned: '2026-12-24' })
    expect(made.status).toBe(200)
    expect(made.json).toMatchObject({
      language: 'en',
      channel: blog.id,
      going: true,
      planned: { day: '2026-12-24' },
      hold: false,
      text: null,
      marker: 1,
    })
    expect(made.json.planned).not.toHaveProperty('at')
    expect(made.json.changed.by.name).toBe('Sam')
    expect((await plan(owner, entry.id, 'en', blog.id, { planned: null })).json).toMatchObject({
      planned: null,
      marker: 2,
    })
    expect(await cell(entry.id, 'en', blog.id)).toMatchObject({ planned: null, marker: 2 })
  })

  test('refuse a plan that is not a day or a moment with an offset', async () => {
    const { owner, blog, make, plan } = await setUp(db())
    const entry = await make()
    for (const planned of ['tomorrow', '2026-02-30', '2026-12-24T09:00', '2026-12-24 09:00', '24/12/2026', ''])
      expect((await plan(owner, entry.id, 'en', blog.id, { planned }, 0)).codes, planned).toEqual([
        'invalid_value planned',
      ])
    expect((await plan(owner, entry.id, 'en', blog.id, { planned: 5 }, 0)).status).toBe(400)
  })

  test('keeps a moment in UTC, with its day in the time zone of the place', async () => {
    const { owner, blog, make, plan } = await setUp(db())
    const entry = await make()
    const paris = await plan(owner, entry.id, 'en', blog.id, { planned: '2026-12-18T23:30:00+00:00' })
    expect(paris.json.planned).toEqual({ day: '2026-12-19', at: '2026-12-18T23:30:00.000Z' })
    const offset = await plan(owner, entry.id, 'en', blog.id, { planned: '2026-12-18T20:00:00-05:00' })
    expect(offset.json.planned).toEqual({ day: '2026-12-19', at: '2026-12-19T01:00:00.000Z' })
    const early = await plan(owner, entry.id, 'en', blog.id, { planned: '2026-12-18T00:30:00+01:00' })
    expect(early.json.planned).toEqual({ day: '2026-12-18', at: '2026-12-17T23:30:00.000Z' })
    // Moving the place to Tokyo changes the day of a new plan.
    const brand = (await owner.ask('GET', '/brand')).json
    await owner.ask('PATCH', '/brand', { marker: brand.marker, timeZone: 'Asia/Tokyo' })
    const tokyo = await plan(owner, entry.id, 'en', blog.id, { planned: '2026-12-18T20:00:00+00:00' })
    expect(tokyo.json.planned).toEqual({ day: '2026-12-19', at: '2026-12-18T20:00:00.000Z' })
    const west = await plan(owner, entry.id, 'en', blog.id, { planned: '2026-12-18T10:00:00-09:00' })
    expect(west.json.planned).toEqual({ day: '2026-12-19', at: '2026-12-18T19:00:00.000Z' })
    const back = await plan(owner, entry.id, 'en', blog.id, { planned: '2026-12-18' })
    expect(back.json.planned).toEqual({ day: '2026-12-18' })
  })

  test('can be put on hold and let go, and a hold stays when the plan changes', async () => {
    const { owner, blog, make, plan } = await setUp(db())
    const entry = await make()
    expect((await plan(owner, entry.id, 'en', blog.id, { hold: true })).json).toMatchObject({
      hold: true,
      planned: null,
    })
    expect((await plan(owner, entry.id, 'en', blog.id, { planned: '2026-12-24' })).json).toMatchObject({
      hold: true,
      planned: { day: '2026-12-24' },
    })
    expect((await plan(owner, entry.id, 'en', blog.id, { hold: false })).json).toMatchObject({
      hold: false,
      planned: { day: '2026-12-24' },
    })
  })

  test('says it is not going, which clears the plan, and keeps it empty', async () => {
    const { owner, blog, make, plan } = await setUp(db())
    const entry = await make()
    await plan(owner, entry.id, 'en', blog.id, { planned: '2026-12-24', hold: true, text: 'x' })
    const no = await plan(owner, entry.id, 'en', blog.id, { going: false })
    expect(no.json).toMatchObject({ going: false, planned: null, hold: true, text: 'x' })
    // Planning something that is not going does nothing to its plan.
    const again = await plan(owner, entry.id, 'en', blog.id, { planned: '2026-12-25' })
    expect(again.json).toMatchObject({ going: false, planned: null })
    expect((await plan(owner, entry.id, 'en', blog.id, { going: true })).json).toMatchObject({
      going: true,
      planned: null,
    })
    expect((await plan(owner, entry.id, 'en', blog.id, { going: true, planned: '2026-12-26' })).json.planned).toEqual({
      day: '2026-12-26',
    })
    expect((await plan(owner, entry.id, 'en', blog.id, { going: false, planned: '2026-12-27' })).json).toMatchObject({
      going: false,
      planned: null,
    })
  })

  test('has text of its own, removed with null, and empty text counts as none', async () => {
    const { owner, blog, make, plan } = await setUp(db())
    const entry = await make()
    expect((await plan(owner, entry.id, 'en', blog.id, { text: 'Read this' })).json.text).toBe('Read this')
    expect((await plan(owner, entry.id, 'en', blog.id, { planned: '2026-12-24' })).json.text).toBe('Read this')
    expect((await plan(owner, entry.id, 'en', blog.id, { text: null })).json.text).toBeNull()
    await plan(owner, entry.id, 'en', blog.id, { text: 'Again' })
    expect((await plan(owner, entry.id, 'en', blog.id, { text: '' })).json.text).toBeNull()
    await plan(owner, entry.id, 'en', blog.id, { text: 'Again' })
    expect((await plan(owner, entry.id, 'en', blog.id, { text: '   ' })).json.text).toBeNull()
    expect((await plan(owner, entry.id, 'en', blog.id, { text: 5 }, 0)).status).toBe(400)
  })

  test('is made by marker 0, and then has marker 1, and a stale marker is refused', async () => {
    const { owner, blog, make, plan, cell } = await setUp(db())
    const entry = await make()
    expect((await plan(owner, entry.id, 'en', blog.id, { hold: true }, 0)).json.marker).toBe(1)
    const stale = await plan(owner, entry.id, 'en', blog.id, { hold: false }, 0)
    expect([stale.status, stale.codes]).toEqual([409, ['changed']])
    expect((await plan(owner, entry.id, 'en', blog.id, { hold: false }, 5)).codes).toEqual(['changed'])
    expect((await plan(owner, entry.id, 'en', blog.id, { hold: false }, 1)).json.marker).toBe(2)
    const old = await plan(owner, entry.id, 'en', blog.id, { hold: true }, 1)
    expect(old.codes).toEqual(['changed'])
    expect((await cell(entry.id, 'en', blog.id))!.hold).toBe(false)
    // A cell that was never changed is not there to change with a marker.
    expect((await plan(owner, entry.id, 'fr', blog.id, { hold: true }, 3)).codes).toEqual(['changed'])
  })

  test('is saved by itself, so two cells change at the same time', async () => {
    const { owner, blog, social, make, plan, gridOf } = await setUp(db())
    const entry = await make()
    const answers = await Promise.all([
      plan(owner, entry.id, 'en', blog.id, { hold: true }, 0),
      plan(owner, entry.id, 'fr', blog.id, { planned: '2026-12-24' }, 0),
      plan(owner, entry.id, 'en', social.id, { going: false }, 0),
    ])
    expect(answers.map(each => each.status)).toEqual([200, 200, 200])
    expect((await gridOf(owner, entry.id)).releases).toHaveLength(3)
    const same = await Promise.all([
      plan(owner, entry.id, 'en', blog.id, { hold: false }, 1),
      plan(owner, entry.id, 'en', blog.id, { hold: false }, 1),
    ])
    expect(same.map(each => each.status).sort()).toEqual([200, 409])
  })

  test('changes nothing in a cell next to it', async () => {
    const { owner, blog, social, make, plan, cell } = await setUp(db())
    const entry = await make()
    const other = await make({ name: 'Two' })
    await plan(owner, entry.id, 'en', blog.id, { planned: '2026-12-24' })
    await plan(owner, entry.id, 'fr', blog.id, { text: 'Salut' })
    await plan(owner, other.id, 'en', blog.id, { hold: true })
    expect(await cell(entry.id, 'fr', blog.id)).toMatchObject({ planned: null, text: 'Salut' })
    expect(await cell(entry.id, 'en', social.id)).toBeUndefined()
    expect(await cell(other.id, 'en', blog.id)).toMatchObject({ planned: null, hold: true })
  })

  test('refuse unknown names and an empty change', async () => {
    const { owner, blog, make, plan } = await setUp(db())
    const entry = await make()
    expect((await plan(owner, entry.id, 'en', blog.id, { colour: 'red' }, 0)).status).toBe(400)
    expect((await owner.ask('PATCH', `/entries/${entry.id}/releases/en/${blog.id}`, {})).status).toBe(400)
    expect((await plan(owner, entry.id, 'en', blog.id, {}, 0)).status).toBeLessThan(500)
  })

  test('is refused for a language that the place or the channel does not have', async () => {
    const { owner, blog, make, plan, type } = await setUp(db())
    const entry = await make()
    const french = await makeChannel(owner, { name: 'Lettre', languages: ['fr'] })
    await changeType(owner, type.id, { channels: [{ id: blog.id }, { id: french.id, since: null }] })
    const no = await plan(owner, entry.id, 'de', blog.id, { hold: true }, 0)
    expect([no.status, no.codes]).toEqual([400, ['invalid_value language']])
    expect((await plan(owner, entry.id, 'en', french.id, { hold: true }, 0)).codes).toEqual(['invalid_value language'])
    expect((await plan(owner, entry.id, 'fr', french.id, { hold: true }, 0)).status).toBe(200)
    expect((await plan(owner, entry.id, 'en', 'nothing', { hold: true }, 0)).codes).toEqual(['not_found'])
  })

  test('is refused for a second language on a type without Languages', async () => {
    const { owner, blog, make, plan } = await setUp(db())
    const single = await makeType(owner, {
      name: 'One',
      plural: 'Ones',
      sending: true,
      channels: [{ id: blog.id }],
      fields: [{ name: 'N', kind: 'text', title: true }],
    })
    const entry = await make({ n: 'x' }, single)
    const no = await plan(owner, entry.id, 'fr', blog.id, { hold: true }, 0)
    expect(no.status).toBeGreaterThanOrEqual(400)
    expect((await plan(owner, entry.id, 'en', blog.id, { hold: true }, 0)).status).toBe(200)
  })

  test('is refused for a channel that was removed', async () => {
    const { owner, blog, make, plan } = await setUp(db())
    const entry = await make()
    await changeChannel(owner, blog.id, { removed: true })
    expect((await plan(owner, entry.id, 'en', blog.id, { hold: true }, 0)).codes).toEqual(['not_found'])
  })

  test('can be changed for a channel that the type does not have', async () => {
    const { owner, make, plan } = await setUp(db())
    const entry = await make()
    const extra = await makeChannel(owner, { name: 'Extra' })
    expect((await plan(owner, entry.id, 'en', extra.id, { hold: true }, 0)).status).toBe(200)
    const { json } = await owner.ask('GET', `/entries/${entry.id}/releases`)
    expect(json.channels).toContain(extra.id)
  })
})

onBothEngines('who changes a cell', db => {
  test('needs Send and View to plan, hold and say not going', async () => {
    const world = await setUp(db())
    const { add, make, plan, blog, cell } = world
    const entry = await make()
    const sender = await add('Sen', viewerWith(['send']))
    expect((await plan(sender, entry.id, 'en', blog.id, { planned: '2026-12-24' }, 0)).status).toBe(200)
    expect((await plan(sender, entry.id, 'en', blog.id, { hold: true })).status).toBe(200)
    expect((await plan(sender, entry.id, 'en', blog.id, { going: false })).status).toBe(200)
    expect(await cell(entry.id, 'en', blog.id)).toMatchObject({ going: false, hold: true })
  })

  test('is refused without Send, also for an editor', async () => {
    const { add, make, plan, blog, cell } = await setUp(db())
    const entry = await make()
    const editor = await add('Ed', editorWith([]))
    const viewer = await add('Vi', viewerWith([]))
    for (const who of [editor, viewer])
      for (const body of [{ planned: '2026-12-24' }, { hold: true }, { going: false }, { planned: null }]) {
        expect((await plan(who, entry.id, 'en', blog.id, body, 0)).codes).toEqual(['not_allowed'])
      }
    expect(await cell(entry.id, 'en', blog.id)).toBeUndefined()
  })

  test('needs Edit to write text, so a viewer who may send can plan but not write', async () => {
    const { add, make, plan, blog, cell } = await setUp(db())
    const entry = await make()
    const sender = await add('Sen', viewerWith(['send']))
    expect((await plan(sender, entry.id, 'en', blog.id, { text: 'Mine' }, 0)).codes).toEqual(['not_allowed'])
    expect((await plan(sender, entry.id, 'en', blog.id, { text: null }, 0)).codes).toEqual(['not_allowed'])
    expect((await plan(sender, entry.id, 'en', blog.id, { text: 'Mine', hold: true }, 0)).codes).toEqual([
      'not_allowed',
    ])
    expect(await cell(entry.id, 'en', blog.id)).toBeUndefined()
    const writer = await add('Wri', editorWith([]))
    expect((await plan(writer, entry.id, 'en', blog.id, { text: 'Mine' }, 0)).status).toBe(200)
    expect((await plan(writer, entry.id, 'en', blog.id, { text: 'Two', hold: true })).codes).toEqual(['not_allowed'])
    const both = await add('Bo', editorWith(['send']))
    expect((await plan(both, entry.id, 'en', blog.id, { text: 'Two', hold: true })).status).toBe(200)
  })

  test('is not found for someone with no access to the type, before anything about permission', async () => {
    const { add, make, plan, blog } = await setUp(db())
    const entry = await make()
    const none = await add('No', { role: 'viewer', usual: 'none', permissions: ['send'], types: {} })
    expect((await plan(none, entry.id, 'en', blog.id, { hold: true }, 0)).codes).toEqual(['not_found'])
    const noSend = await add('No2', { role: 'viewer', usual: 'none', permissions: [], types: {} })
    expect((await plan(noSend, entry.id, 'en', blog.id, { hold: true }, 0)).codes).toEqual(['not_found'])
  })

  test('is read by anyone who can see the entry', async () => {
    const { add, make, grid, owner, blog, plan } = await setUp(db())
    const entry = await make()
    await plan(owner, entry.id, 'en', blog.id, { text: 'Hi' })
    const viewer = await add('Vi')
    expect((await grid(viewer, entry.id)).json.releases[0]).toMatchObject({ text: 'Hi' })
  })
})

onBothEngines('the grid in the trash and the activity', db => {
  test('writes a change of a cell into the activity of its entry', async () => {
    const { owner, blog, make, plan, add } = await setUp(db())
    const entry = await make()
    const said = async (who: typeof owner) =>
      (await who.ask('GET', '/activity?limit=100')).json.items.filter(
        (each: { action: string }) => each.action === 'release_changed',
      )
    expect(await said(owner)).toEqual([])
    await plan(owner, entry.id, 'fr', blog.id, { planned: '2026-12-24' })
    await plan(owner, entry.id, 'fr', blog.id, { hold: true })
    const items = await said(owner)
    expect(items).toHaveLength(2)
    expect(items[0]).toMatchObject({ entry: { id: entry.id, title: 'Hello' }, by: { name: 'Sam' } })
    // A refused change leaves nothing behind.
    await plan(owner, entry.id, 'fr', blog.id, { hold: true }, 0)
    expect(await said(owner)).toHaveLength(2)
    const blind = await add('Blind', { role: 'viewer', usual: 'none', permissions: [], types: {} })
    expect(await said(blind)).toEqual([])
  })

  test('has its planned days cleared when the entry is restored, and only those', async () => {
    const { owner, blog, social, make, plan, cell } = await setUp(db())
    const entry = await make()
    const other = await make({ name: 'Other' })
    await plan(owner, entry.id, 'en', blog.id, { planned: '2026-12-24T10:00:00+01:00', hold: true, text: 'Hi' })
    await plan(owner, entry.id, 'fr', social.id, { planned: '2026-12-25' })
    await plan(owner, entry.id, 'en', social.id, { going: false })
    await plan(owner, other.id, 'en', blog.id, { planned: '2026-12-24' })
    expect((await owner.ask('DELETE', `/entries/${entry.id}`)).status).toBe(204)
    expect((await cell(entry.id, 'en', blog.id))?.planned).toBeTruthy()
    expect((await owner.ask('POST', `/entries/${entry.id}/restore`)).status).toBe(204)
    expect(await cell(entry.id, 'en', blog.id)).toMatchObject({
      planned: null,
      hold: true,
      text: 'Hi',
      going: true,
      marker: 2,
    })
    expect(await cell(entry.id, 'fr', social.id)).toMatchObject({ planned: null, marker: 2 })
    expect(await cell(entry.id, 'en', social.id)).toMatchObject({ going: false, marker: 1 })
    expect((await cell(other.id, 'en', blog.id))!.planned).toEqual({ day: '2026-12-24' })
  })

  test('is deleted with the entry for good, and not before', async () => {
    const { owner, blog, make, plan } = await setUp(db())
    const entry = await make()
    await plan(owner, entry.id, 'en', blog.id, { hold: true })
    const count = async () => (await db().selectFrom('releases').select('entry_id').execute()).length
    expect(await count()).toBe(1)
    await owner.ask('DELETE', `/entries/${entry.id}`)
    expect(await count()).toBe(1)
    expect((await owner.ask('POST', `/entries/${entry.id}/delete-for-good`)).status).toBe(204)
    expect(await count()).toBe(0)
  })
})
