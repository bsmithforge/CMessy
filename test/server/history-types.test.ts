// Earlier versions of entries after their type changed, or after something was deleted for good.

import { expect, test } from 'vitest'
import { onBothEngines } from './engines.ts'
import { send } from './file-tools.ts'
import {
  changed,
  convertTo,
  edit,
  field,
  history,
  kindsOf,
  make,
  makeType,
  opens,
  option,
  put,
  restore,
  setField,
  setUp,
  version,
} from './history-tools.ts'

onBothEngines('versions after their type changed', db => {
  test('say what they said in the kind that a field is now, there and back', async () => {
    const world = await setUp(db())
    const { ed, jo, goats } = world
    const entry = await make(ed, goats, { nick: '12' })
    await edit(jo, entry, { nick: 'twelve' })
    await edit(ed, entry, { nick: '13' })
    const said = async () =>
      (await history(ed, entry)).items.map(each =>
        each.changes.map(({ name, kind, how, was, now }) => ({ name, kind, how, was, now })),
      )
    const before = await said()
    const [third, second, first] = (await history(ed, entry)).items.map(each => each.id)
    await convertTo(world, goats, 'Nick', 'number')
    // "twelve" is no number, so the versions that led to it and away from it have nothing to say.
    expect(await said()).toEqual([[]])
    expect((await version(ed, entry, third!)).values).toEqual({ name: 'One', nick: 13 })
    expect((await version(ed, entry, second!)).values).toEqual({ name: 'One' })
    expect((await version(ed, entry, first!)).values).toEqual({ name: 'One', nick: 12 })
    await edit(jo, entry, { nick: 14 })
    expect((await said())[0]).toEqual([{ name: 'Nick', kind: 'number', how: 'changed', was: 13, now: 14 }])

    // Going back leaves a field alone that had something which doesn't fit it any more.
    expect((await restore(ed, entry, second!)).values.nick).toBe(14)
    expect(await kindsOf(ed, entry)).toEqual(['changed', 'added'])
    expect((await restore(ed, entry, first!)).values.nick).toBe(12)

    await convertTo(world, goats, 'Nick', 'text')
    const now = await said()
    expect(now[0]).toEqual([{ name: 'Nick', kind: 'text', how: 'changed', was: '14', now: '12' }])
    expect(now[1]).toEqual([{ name: 'Nick', kind: 'text', how: 'changed', was: '13', now: '14' }])
    expect(now.slice(2)).toEqual([[]])
    expect(before[0]![0]).toMatchObject({ was: 'twelve', now: '13' })
  })

  test('follow a text that becomes a choice, and formatted text that becomes plain', async () => {
    const world = await setUp(db())
    const { ed, jo, goats } = world
    const entry = await make(ed, goats, { nick: 'Red', body: '**bold** one' })
    await edit(jo, entry, { nick: 'Blue', body: 'two' })
    const other = await make(ed, goats, { name: 'Two', nick: 'Red' })
    const type = await convertTo(world, goats, 'Nick', 'choice')
    await convertTo(world, goats, 'Body', 'long_text')
    expect(await changed(ed, entry)).toMatchObject([
      { name: 'Nick', kind: 'choice', was: option(type, 'Nick', 'Red'), now: option(type, 'Nick', 'Blue') },
      { name: 'Body', kind: 'long_text', how: 'changed' },
    ])
    expect((await version(ed, entry, 1)).values).toEqual({
      name: 'One',
      nick: option(type, 'Nick', 'Red'),
      body: 'bold one',
    })
    expect((await version(ed, other, 0)).values.nick).toBe(option(type, 'Nick', 'Red'))
    const back = await restore(ed, entry, 1)
    expect(back.values).toMatchObject({ nick: option(type, 'Nick', 'Red'), body: 'bold one' })
  })

  test('go along when a field of one entry becomes one of the type', async () => {
    const world = await setUp(db())
    const { sam, ed, jo, goats } = world
    const photo = await put(world, ed)
    const friend = await make(ed, goats, { name: 'Friend' })
    const extra = [
      { name: 'Horn', kind: 'number', value: 4 },
      { name: 'Pics', kind: 'file', value: [photo] },
      { name: 'Mates', kind: 'link', value: [friend.id] },
    ]
    const entry = await make(ed, goats, {}, { extra })
    const change = entry.extra.map(({ id }) => ({ id, value: null }))
    await edit(jo, entry, {}, { extra: change })
    const [horn] = entry.extra
    await edit(ed, entry, {}, { extra: [{ id: horn!.id, value: 6 }] })
    let type = goats
    for (const ref of ['extra:number:horn', 'extra:file:pics', 'extra:link:mates']) {
      const { marker } = (await sam.ask('GET', `/types/${goats.id}`)).json
      const done = await sam.ask('POST', `/types/${goats.id}/extra-fields/adopt`, { ref, marker })
      expect([done.status, done.codes]).toEqual([200, []])
      type = done.json.type
    }
    const { items } = await history(ed, entry)
    const about = (name: string) => ({ id: field(type, name).id, name })
    expect(items.map(each => each.changes)).toMatchObject([
      [{ ...about('Horn'), how: 'added', now: 6 }],
      [
        { ...about('Horn'), how: 'removed', was: 4 },
        { ...about('Pics'), how: 'removed', was: [photo] },
        { ...about('Mates'), how: 'removed', was: [friend.id] },
      ],
      [],
    ])
    expect(items.flatMap(each => each.changes).every(each => !each.extra)).toBe(true)
    const first = await version(ed, entry, 2)
    expect(first).toMatchObject({ values: { horn: 4, pics: [photo], mates: [friend.id] }, extra: [] })
    expect(await opens(jo, photo)).toBe(true)
    // Its files went along too, so nobody opens them by what is hidden now.
    await setField(world, type, 'Pics', { hidden: true })
    expect(await opens(jo, photo)).toBe(false)
    await setField(world, type, 'Pics', { hidden: false })
    expect((await restore(ed, entry, 2)).values).toMatchObject({ horn: 4, pics: [photo], mates: [friend.id] })
  })

  test('forget a field that is deleted for good, with its files', async () => {
    const world = await setUp(db())
    const { sam, ed, jo, goats, boss } = world
    const photo = await put(world, ed)
    const entry = await make(ed, goats, { photos: [photo], nick: 'a', story: 'secret' })
    await edit(jo, entry, { photos: null, nick: 'b', story: null })
    for (const name of ['Photos', 'Story']) {
      await setField(world, goats, name, { hidden: true })
      const { marker } = (await sam.ask('GET', `/types/${goats.id}`)).json
      const path = `/types/${goats.id}/fields/${field(goats, name).id}?marker=${marker}`
      expect((await boss.ask('DELETE', path)).status).toBe(204)
    }
    const rows = await db().selectFrom('revisions').select('before').where('entry_id', '=', entry.id).execute()
    const kept = JSON.stringify(rows)
    for (const word of ['secret', photo, field(goats, 'Photos').id, field(goats, 'Story').id])
      expect(kept).not.toContain(word)
    expect(await db().selectFrom('revision_files').selectAll().execute()).toEqual([])
    expect(await db().selectFrom('files').select('id').execute()).toEqual([])
    expect(await changed(ed, entry)).toMatchObject([{ name: 'Nick', was: 'a', now: 'b' }])
    expect((await restore(ed, entry, 1)).values).toEqual({ name: 'One', nick: 'a' })
  })

  test('go with an entry that is deleted for good, and so do their files', async () => {
    const world = await setUp(db())
    const { ed, jo, goats, boss } = world
    const [lone, both] = [await put(world, ed, 'lone.txt'), await put(world, ed, 'both.txt')]
    const entry = await make(ed, goats, { photos: [lone, both] })
    await edit(jo, entry, { photos: null })
    const other = await make(ed, goats, { name: 'Two', photos: [both] })
    await boss.ask('DELETE', `/entries/${entry.id}`)
    expect((await boss.ask('POST', `/entries/${entry.id}/delete-for-good`)).status).toBe(204)
    const rows = await db().selectFrom('revisions').select('entry_id').distinct().execute()
    expect(rows).toEqual([{ entry_id: other.id }])
    expect(await db().selectFrom('revision_files').selectAll().execute()).toEqual([])
    expect(await db().selectFrom('files').select('id').execute()).toEqual([{ id: both }])
  })

  test('lose a file that is deleted for good, and still open', async () => {
    const world = await setUp(db())
    const { sam, ed, jo, goats } = world
    const photo = await put(world, ed)
    const entry = await make(ed, goats, { photos: [photo], nick: 'a' })
    await edit(jo, entry, { photos: null, nick: 'b' })
    expect((await send(world, sam, 'POST', `/files/${photo}/delete-for-good`)).status).toBe(204)
    expect(await db().selectFrom('files').select('id').execute()).toEqual([])
    expect((await version(ed, entry, 1)).files).toEqual([])
    expect((await restore(ed, entry, 1)).values).toEqual({ name: 'One', nick: 'a' })
  })

  test('do not keep a file that was deleted for good from the log', async () => {
    const world = await setUp(db())
    const { ed, jo, goats, boss } = world
    const scan = await put(world, ed)
    const entry = await make(ed, goats, { scans: [scan] })
    await edit(jo, entry, { nick: 'x' })
    const { items } = (await boss.ask('GET', `/entries/${entry.id}/log`)).json
    await boss.ask('DELETE', `/entries/${entry.id}/log/${items[0].id}`)
    expect((await boss.ask('POST', `/entries/${entry.id}/log/${items[0].id}/delete-for-good`)).status).toBe(204)
    // The history never shows running fields, so nobody would know why the file is still there.
    expect(await opens(ed, scan)).toBe(false)
    expect(await db().selectFrom('files').select('id').execute()).toEqual([])
  })

  test('do not keep what was deleted for good from the log', async () => {
    const world = await setUp(db())
    const { ed, jo, vi, goats, boss } = world
    const entry = await make(ed, goats, { mood: 'shy' })
    await edit(jo, entry, { nick: 'x' })
    const { items } = (await boss.ask('GET', `/entries/${entry.id}/log`)).json
    await boss.ask('DELETE', `/entries/${entry.id}/log/${items[0].id}`)
    expect((await boss.ask('POST', `/entries/${entry.id}/log/${items[0].id}/delete-for-good`)).status).toBe(204)
    await setField(world, goats, 'Mood', { running: false })
    expect((await version(vi, entry, 1)).values).toEqual({ name: 'One' })
  })

  test('do not keep it either if only one entry had the field', async () => {
    const world = await setUp(db())
    const { ed, jo, goats, boss } = world
    const scan = await put(world, ed)
    const extra = [
      { name: 'Doses', kind: 'text', value: '5 ml', running: true },
      { name: 'Papers', kind: 'file', value: [scan], running: true },
    ]
    const entry = await make(ed, goats, {}, { extra })
    await edit(jo, entry, { nick: 'x' })
    const log = `/entries/${entry.id}/log`
    for (const { id } of (await boss.ask('GET', log)).json.items) {
      await boss.ask('DELETE', `${log}/${id}`)
      expect((await boss.ask('POST', `${log}/${id}/delete-for-good`)).status).toBe(204)
    }
    expect(await db().selectFrom('files').select('id').execute()).toEqual([])
    await edit(jo, entry, {}, { extra: entry.extra.map(({ id }) => ({ id, running: false })) })
    expect((await version(ed, entry, 1)).extra.map(each => each.value)).toEqual([undefined, undefined])
  })

  test('leave a field alone that kept every value in the log then', async () => {
    const world = await setUp(db())
    const { ed, jo, goats } = world
    const extra = [{ name: 'Doses', kind: 'text', value: '5 ml', running: true }]
    const entry = await make(ed, goats, { mood: 'shy', nick: 'a' }, { extra })
    const { id } = entry.extra[0]!
    await edit(jo, entry, { nick: 'b' })
    await setField(world, goats, 'Mood', { running: false })
    await edit(ed, entry, { mood: 'bold' }, { extra: [{ id, running: false, value: '9 ml' }] })
    // It only ran until then, so its change is there, and before that nobody is told that it was empty.
    const all = [await version(ed, entry, 0), await version(ed, entry, 1), await version(ed, entry, 2)]
    expect(all.map(each => each.changes.map(one => [one.name, one.was, one.now]))).toEqual([
      [['Mood', 'shy', 'bold']],
      [['Nick', 'a', 'b']],
      [],
    ])
    expect(all[1]!.was!.values).toEqual({ name: 'One', nick: 'a' })
    expect(all[2]!.values).toEqual({ name: 'One', nick: 'a' })
    const back = await restore(ed, entry, 2)
    expect(back.values).toEqual({ name: 'One', nick: 'a', mood: 'bold' })
    expect(back.extra).toMatchObject([{ id, value: '9 ml' }])
    expect(back.extra[0]).not.toHaveProperty('running')
  })

  test('know that a field ran for one entry before its type had it', async () => {
    const world = await setUp(db())
    const { sam, ed, jo, goats } = world
    const extra = [{ name: 'Doses', kind: 'text', value: '5 ml', running: true }]
    const entry = await make(ed, goats, { nick: 'a' }, { extra })
    await edit(jo, entry, { nick: 'b' })
    const { marker } = (await sam.ask('GET', `/types/${goats.id}`)).json
    const body = { ref: 'extra:text:doses', marker }
    const { json } = await sam.ask('POST', `/types/${goats.id}/extra-fields/adopt`, body)
    await setField(world, json.type, 'Doses', { running: false })
    expect((await changed(ed, entry)).map(each => each.name)).toEqual(['Nick'])
    expect((await restore(ed, entry, 1)).values).toEqual({ name: 'One', nick: 'a', doses: '5 ml' })
  })

  test('of a type that has almost nothing work as well', async () => {
    const world = await setUp(db())
    const bare = await makeType(world.sam, {
      ...{ name: 'Bare', plural: 'Bares' },
      fields: [{ name: 'Name', kind: 'text', title: true }],
    })
    const entry = await make(world.sam, bare, {})
    await edit(world.ed, entry, { name: 'Two' })
    const opened = await version(world.vi, entry, 0)
    expect(opened).toMatchObject({ title: 'Two', was: { values: { name: 'One' } }, files: [], linked: [] })
    expect((await version(world.vi, entry, 1)).title).toBe('One')
  })
})
