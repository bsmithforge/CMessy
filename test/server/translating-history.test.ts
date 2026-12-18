// Each language has its own history, and what a field does when it starts or stops to differ by language.

import { expect, test } from 'vitest'
import { newId } from '../../src/server/data/ids.ts'
import { onBothEngines } from './engines.ts'
import { upload } from './file-tools.ts'
import { longAgo } from './history-tools.ts'
import { setUp } from './translating-tools.ts'

const names = (items: { changes: { name: string }[] }[]) => [
  ...new Set(items.flatMap(each => each.changes.map(c => c.name))),
]

onBothEngines('the history of a language', db => {
  test('holds only what that language says, and shared changes go to the first language', async () => {
    const world = await setUp(db())
    const { owner, make, save } = world
    const entry = await make({ name: 'Hello', code: 'A1', blurb: 'One' })
    const timeline = async (language?: string) =>
      (await owner.ask('GET', `/entries/${entry.id}/history${language ? `?language=${language}` : ''}`)).json.items
    await longAgo(db(), entry.id, 90)
    await save(entry.id, { name: 'Bonjour', blurb: 'Un' }, 'fr')
    await longAgo(db(), entry.id, 60)
    await save(entry.id, { code: 'B2' }, 'fr')
    await longAgo(db(), entry.id, 31)
    expect(names(await timeline('fr'))).toEqual(expect.arrayContaining(['Name', 'Blurb']))
    expect(names(await timeline('fr'))).not.toContain('Code')
    expect(names(await timeline())).toContain('Code')
    expect(names(await timeline())).not.toContain('Blurb')

    // A version of French only has what French says of its own.
    const [newest] = await timeline('fr')
    const version = (await owner.ask('GET', `/entries/${entry.id}/history/${newest.id}?language=fr`)).json
    expect(version.values.blurb).toBe('Un')
    expect(version).toMatchObject({ title: 'Bonjour' })
    expect(version.values).not.toHaveProperty('code')
    // The first language's versions do not know French.
    for (const each of await timeline()) {
      const one = (await owner.ask('GET', `/entries/${entry.id}/history/${each.id}`)).json
      expect(one.title).not.toBe('Bonjour')
    }
  })

  test('is restored without touching shared values and extra fields', async () => {
    const world = await setUp(db())
    const { owner, make, save, read } = world
    const entry = await make({ name: 'Hello', code: 'A1', blurb: 'One' })
    const hist = async (language: string) =>
      (await owner.ask('GET', `/entries/${entry.id}/history?language=${language}`)).json.items as { id: string }[]
    await longAgo(db(), entry.id, 120)
    await save(entry.id, { blurb: 'Un' }, 'fr')
    await longAgo(db(), entry.id, 90)
    await save(entry.id, { blurb: 'Deux' }, 'fr')
    await longAgo(db(), entry.id, 60)
    const [latest, ...older] = await hist('fr')
    expect(latest).toBeTruthy()
    // The version that said "Un".
    let target = ''
    for (const each of older) {
      const one = (await owner.ask('GET', `/entries/${entry.id}/history/${each.id}?language=fr`)).json
      if (one.values.blurb === 'Un') target = each.id
    }
    expect(target).not.toBe('')

    await save(entry.id, { code: 'Z9' })
    const { marker } = await read(entry.id)
    const extra = await owner.ask('PATCH', `/entries/${entry.id}`, {
      marker,
      values: {},
      extra: [{ name: 'Note', kind: 'text', value: 'kept' }],
    })
    expect(extra.status).toBe(200)
    const mine = await read(entry.id, 'fr')
    const back = await owner.ask('POST', `/entries/${entry.id}/history/${target}/restore?language=fr`, {
      marker: mine.marker,
    })
    expect(back.status).toBe(200)
    const after = await read(entry.id, 'fr')
    expect(after.values).toMatchObject({ blurb: 'Un', code: 'Z9' })
    expect(after.extra).toEqual(mine.extra)
    expect((await read(entry.id)).extra).toEqual(extra.json.extra)
    expect((await read(entry.id)).values).toMatchObject({ blurb: 'One', code: 'Z9' })
  })

  test('puts what someone gave up into the history of the language that has it', async () => {
    const { owner, make, save, read } = await setUp(db())
    const entry = await make({ name: 'Hello', code: 'A1', blurb: 'One' })
    const { marker } = await read(entry.id, 'fr')
    const answer = await owner.ask('PATCH', `/entries/${entry.id}?language=fr`, {
      marker,
      values: {},
      asides: [{ id: newId(), values: { blurb: 'Gave up', code: 'Shared gave up' }, extra: [] }],
    })
    expect(answer.status).toBe(200)
    const kinds = async (language: string) =>
      (await owner.ask('GET', `/entries/${entry.id}/history?language=${language}`)).json.items
    const fr = (await kinds('fr')).filter((each: { kind: string }) => each.kind === 'aside')
    const en = (await kinds('en')).filter((each: { kind: string }) => each.kind === 'aside')
    expect(fr.map((each: { changes: { name: string }[] }) => names([each]))).toEqual([['Blurb']])
    expect(en.map((each: { changes: { name: string }[] }) => names([each]))).toEqual([['Code']])
    expect((await read(entry.id, 'fr')).values.blurb).toBeUndefined()
    expect(save).toBeTruthy()
  })
})

onBothEngines('a field that starts or stops to differ by language', db => {
  test('moves only the first language, and keeps the others hidden until it differs again', async () => {
    const { make, read, save, vary, retype } = await setUp(db())
    const entry = await make({ name: 'Hello', code: 'A1', blurb: 'One' })
    await save(entry.id, { blurb: 'Un', code: 'B2' }, 'fr')
    await save(entry.id, { code: 'C3' })

    // Code starts to differ: the first language's value is the one that moves, French has none yet.
    await vary('code', true)
    expect((await read(entry.id)).values.code).toBe('C3')
    expect((await read(entry.id, 'fr')).values.code).toBeUndefined()
    await save(entry.id, { code: 'Fr 1' }, 'fr')
    expect((await read(entry.id)).values.code).toBe('C3')

    // Stops again: everyone sees the first language's value, and what French wrote waits.
    await vary('code', false)
    expect((await read(entry.id, 'fr')).values.code).toBe('C3')
    expect((await read(entry.id, 'de')).values.code).toBe('C3')
    await vary('code', true)
    expect((await read(entry.id, 'fr')).values.code).toBe('Fr 1')

    // The same for text that was always French's own.
    await vary('blurb', false)
    expect((await read(entry.id, 'fr')).values.blurb).toBe('One')
    await vary('blurb', true)
    expect((await read(entry.id, 'fr')).values.blurb).toBe('Un')

    // Switching languages off and on moves nothing.
    expect((await retype({ languages: false })).status).toBe(200)
    expect((await read(entry.id)).values).toMatchObject({ blurb: 'One', code: 'C3' })
    await retype({ languages: true })
    expect((await read(entry.id, 'fr')).values).toMatchObject({ blurb: 'Un', code: 'Fr 1' })
  })

  test('keeps the links and files of a long text of another language, and brings them back', async () => {
    const world = await setUp(db())
    const { owner, make, read, save, vary } = world
    const [f1, f2] = [await upload(world, owner, 'a.txt', 'a'), await upload(world, owner, 'b.txt', 'b')]
    const [to1, to2] = [await make({ name: 'Target 1' }), await make({ name: 'Target 2' })]
    const entry = await make({ name: 'Hello', body: `![a](file:${f1.id}) [t](entry:${to1.id})` })
    await save(entry.id, { body: `![b](file:${f2.id}) [t](entry:${to2.id})` }, 'fr')

    // What French links to and uses is its own.
    const ids = (list: { id: string }[]) => list.map(each => each.id)
    const en = await read(entry.id)
    const fr = await read(entry.id, 'fr')
    expect([ids(en.files), ids(en.linked)]).toEqual([[f1.id], [to1.id]])
    expect([ids(fr.files), ids(fr.linked)]).toEqual([[f2.id], [to2.id]])
    const rows = async () => ({
      links: (await db().selectFrom('links').select(['to_id', 'language']).where('from_id', '=', entry.id).execute())
        .map(each => `${each.language} ${each.to_id}`)
        .sort(),
      files: (
        await db().selectFrom('file_uses').select(['file_id', 'language']).where('entry_id', '=', entry.id).execute()
      )
        .map(each => `${each.language} ${each.file_id}`)
        .sort(),
    })
    const both = {
      links: [`fr ${to2.id}`, `main ${to1.id}`].sort(),
      files: [`fr ${f2.id}`, `main ${f1.id}`].sort(),
    }
    expect(await rows()).toEqual(both)

    // Stops to differ: only the first language's are seen, and French's are still there.
    await vary('body', false)
    const same = await read(entry.id, 'fr')
    expect([ids(same.files), ids(same.linked)]).toEqual([[f1.id], [to1.id]])
    expect(same.values.body).toBe(en.values.body)
    expect(await rows()).toEqual(both)
    await vary('body', true)
    const again = await read(entry.id, 'fr')
    expect(again.values.body).toBe(fr.values.body)
    expect([ids(again.files), ids(again.linked)]).toEqual([[f2.id], [to2.id]])
  })

  test('does not show or search a hidden value of another language, also when the shared one is empty', async () => {
    const { owner, make, read, save, vary } = await setUp(db())
    const entry = await make({ name: 'Hello' })
    const found = async (text: string) =>
      (await owner.ask('GET', `/search?text=${text}`)).json.items.map((each: { id: string }) => each.id)
    await vary('code', true)
    await save(entry.id, { code: '2001' })
    await save(entry.id, { code: '1999' }, 'fr')
    expect(await found('1999')).toEqual([entry.id])

    await vary('code', false)
    expect((await read(entry.id, 'fr')).values.code).toBe('2001')
    expect(await found('1999')).toEqual([])
    await save(entry.id, { code: null })
    expect((await read(entry.id, 'fr')).values.code).toBeUndefined()
    // Saving something else in French must not bring the hidden value back into the words.
    await save(entry.id, { name: 'Bonjour' }, 'fr')
    expect((await read(entry.id, 'fr')).values.code).toBeUndefined()
    expect(await found('1999')).toEqual([])
    expect(await found('2001')).toEqual([])

    await vary('code', true)
    expect((await read(entry.id, 'fr')).values.code).toBe('1999')
    expect(await found('1999')).toEqual([entry.id])
    expect(await found('2001')).toEqual([])
  })

  test('is removed in every language, hidden ones too, when it is deleted for good', async () => {
    const { owner, type, make, save, vary, read } = await setUp(db())
    const entry = await make({ name: 'Hello', blurb: 'One', body: 'Hello' })
    await save(entry.id, { blurb: 'Un', body: 'Bonjour' }, 'fr')
    await vary('blurb', false)
    await vary('body', false)
    const now = (await owner.ask('GET', `/types/${type.id}`)).json
    const hidden = now.fields.map((each: { title: boolean }) => ({ ...each, hidden: !each.title }))
    const hide = await owner.ask('PATCH', `/types/${type.id}`, { marker: now.marker, fields: hidden })
    expect(hide.status).toBe(200)
    let marker = hide.json.marker
    for (const key of ['blurb', 'body']) {
      const id = hide.json.fields.find((each: { key: string }) => each.key === key).id
      const gone = await owner.ask('DELETE', `/types/${type.id}/fields/${id}?marker=${marker}`)
      expect(gone.status).toBe(204)
      marker = (await owner.ask('GET', `/types/${type.id}`)).json.marker
      const versions = await db().selectFrom('versions').select('values').where('entry_id', '=', entry.id).execute()
      expect(JSON.stringify(versions)).not.toContain(id)
      const texts = await db().selectFrom('texts').select('field_id').where('entry_id', '=', entry.id).execute()
      expect(texts.map(each => each.field_id)).not.toContain(id)
    }
    expect(JSON.stringify((await read(entry.id, 'fr')).values)).not.toMatch(/Un|Bonjour/)
  })

  test('is converted in every language, hidden ones too', async () => {
    const { owner, type, make, save, vary, read } = await setUp(db())
    const entry = await make({ name: 'Hello', blurb: '12' })
    await save(entry.id, { blurb: '34' }, 'fr')
    await vary('blurb', false)
    const now = (await owner.ask('GET', `/types/${type.id}`)).json
    const id = now.fields.find((each: { key: string }) => each.key === 'blurb').id
    // Long text goes to text, which is not shared, so the hidden French value has to follow.
    const done = await owner.ask('POST', `/types/${type.id}/fields/${id}/convert`, {
      kind: 'text',
      marker: now.marker,
      apply: true,
    })
    expect(done.status).toBe(200)
    await vary('blurb', true)
    expect((await read(entry.id)).values.blurb).toBe('12')
    expect((await read(entry.id, 'fr')).values.blurb).toBe('34')
  })
})

onBothEngines('searching in another language', db => {
  test('looks through its words only while its type shows languages, the field differs and the place has it', async () => {
    const { owner, make, save, vary, retype } = await setUp(db())
    const entry = await make({ name: 'Hello', blurb: 'One' })
    await save(entry.id, { blurb: 'bonjour monde' }, 'fr')
    const found = async (text: string) =>
      (await owner.ask('GET', `/search?text=${text}`)).json.items.map((each: { id: string }) => each.id)
    const place = (languages: string[]) => owner.ask('PUT', '/languages', { languages, language: 'en' })
    expect(await found('monde')).toEqual([entry.id])
    expect(await found('one')).toEqual([entry.id])

    await retype({ languages: false })
    expect(await found('monde')).toEqual([])
    expect(await found('one')).toEqual([entry.id])
    await retype({ languages: true })

    await vary('blurb', false)
    expect(await found('monde')).toEqual([])
    await vary('blurb', true)
    expect(await found('monde')).toEqual([entry.id])

    expect((await place(['en', 'de'])).status).toBe(200)
    expect(await found('monde')).toEqual([])
    await place(['en', 'fr', 'de'])
    expect(await found('monde')).toEqual([entry.id])
  })
})
