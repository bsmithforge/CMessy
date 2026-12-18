// Rows of another language are neither mixed in nor removed. Only one language is used so far,
// so these tests put French rows straight into the tables and see that nothing notices them.

import { expect, test } from 'vitest'
import { removeUnused } from '../../src/server/actions/files.ts'
import type { Database } from '../../src/server/data/database.ts'
import { usesOf } from '../../src/server/data/files.ts'
import { startingAccess } from '../../src/shared/access.ts'
import type { Entry } from '../../src/shared/entries.ts'
import type { EntryType } from '../../src/shared/types.ts'
import { emptyShape, type Shape } from '../../src/shared/views.ts'
import { setUpInstall } from './browser.ts'
import { onBothEngines } from './engines.ts'
import { upload } from './file-tools.ts'

const name = { name: 'Name', kind: 'text', title: true }
const field = (type: EntryType, key: string) => type.fields.find(each => each.key === key)!

/** A type with a field of each kind that has rows for languages, and three entries to put French next to. */
async function setUp(db: Database) {
  const install = await setUpInstall(db)
  const { owner } = install
  const made = await owner.ask('POST', '/types', {
    ...{ name: 'Thing', plural: 'Things', icon: 'star', color: 'green', private: false },
    fields: [
      name,
      { name: 'Body', kind: 'rich_text' },
      { name: 'Year', kind: 'text' },
      { name: 'Friends', kind: 'link', many: true },
      { name: 'Photos', kind: 'file', many: true },
      { name: 'Weight', kind: 'number' },
    ],
  })
  if (made.status !== 201) throw new Error(`Not made: ${made.codes}`)
  const type: EntryType = made.json
  const file = async (word: string) => (await upload(install, owner, `${word}.txt`, word)).id
  const [f1, f2, f3, f4] = [await file('one'), await file('two'), await file('three'), await file('four')] as const
  const add = async (values: object, extra: object[] = []): Promise<Entry> => {
    const { status, json, codes } = await owner.ask('POST', '/entries', { type: type.id, values, extra })
    if (status !== 201) throw new Error(`Not added: ${codes}`)
    return json
  }
  const b = await add({ name: 'Bravo', year: '1999', weight: 5, photos: [f2] })
  const c = await add({ name: 'Charlie', year: '2001', weight: 1 })
  const a = await add(
    { name: 'Alpha', body: `Hello ![pic](file:${f1})`, year: 'long ago', weight: 3, photos: [f1, f3] },
    [
      { name: 'Mate', kind: 'link', value: [b.id] },
      { name: 'Scan', kind: 'file', value: [f1] },
    ],
  )
  const link = async (entry: Entry, friends: string[]) =>
    (await owner.ask('PATCH', `/entries/${entry.id}`, { marker: entry.marker, values: { friends } })).json as Entry
  const a2 = await link(a, [b.id])
  const b2 = await link(b, [a.id, c.id])
  return { ...install, db, type, f1, f2, f3, f4, a: a2, b: b2, c, file }
}
type World = Awaited<ReturnType<typeof setUp>>

const ids = (world: World) => ({ title: field(world.type, 'name').id, body: field(world.type, 'body').id })

/** French next to every entry, with other targets and files, and with files that only French uses. */
async function addFrench(world: World) {
  const { db, type, a, b, c, f1, f2, f3, f4 } = world
  const { brand_id } = await db
    .selectFrom('types')
    .select('brand_id')
    .where('id', '=', type.id)
    .executeTakeFirstOrThrow()
  const { title, body } = ids(world)
  const language = 'fr'
  const friends = field(type, 'friends').id
  const photos = field(type, 'photos').id
  const mate = a.extra[0]!.id
  const entry = (each: Entry) => ({ entry_id: each.id, language })
  const where = { brand_id, language }

  await db
    .insertInto('versions')
    .values(
      [a, b, c].map(each => ({
        ...{ brand_id, entry_id: each.id, language, marker: 1 },
        values: JSON.stringify({ [title]: `${each.title} fr` }),
        sort: JSON.stringify({ [title]: `${each.title.toLowerCase()} fr` }),
      })),
    )
    .execute()
  // Dutch comes after the main language in the order of the codes, so a title of its own can't be hidden by it.
  await db
    .insertInto('versions')
    .values(
      [a, b, c].map(each => ({
        ...{ brand_id, entry_id: each.id, language: 'nl', marker: 1 },
        values: JSON.stringify({ [title]: `${each.title} nl` }),
        sort: JSON.stringify({ [title]: `${each.title.toLowerCase()} nl` }),
      })),
    )
    .execute()
  await db
    .insertInto('texts')
    .values([
      { ...entry(a), field_id: body, text: `Bonjour ![pic](file:${f1}) [Bravo](entry:${b.id})` },
      { ...entry(b), field_id: body, text: 'Deuxieme' },
    ])
    .execute()
  await db
    .insertInto('words')
    .values([
      { ...entry(a), field_id: title, text: 'alpha fr' },
      { ...entry(a), field_id: body, text: 'bonjour pic bravo' },
      { ...entry(b), field_id: body, text: 'deuxieme' },
      { ...entry(c), field_id: title, text: 'charlie fr' },
    ])
    .execute()
  await db
    .insertInto('links')
    .values([
      { ...where, from_id: a.id, field_id: friends, to_id: c.id, place: 0 },
      { ...where, from_id: a.id, field_id: mate, to_id: c.id, place: 0 },
      { ...where, from_id: a.id, field_id: body, to_id: b.id, place: 0 },
      // Only French has links from Charlie.
      { ...where, from_id: c.id, field_id: friends, to_id: a.id, place: 0 },
      { ...where, from_id: c.id, field_id: friends, to_id: b.id, place: 1 },
    ])
    .execute()
  await db
    .insertInto('file_uses')
    .values([
      // The same file is in both languages of one text.
      { ...where, entry_id: a.id, field_id: body, file_id: f1, place: 0 },
      { ...where, entry_id: a.id, field_id: photos, file_id: f3, place: 0 },
      { ...where, entry_id: b.id, field_id: photos, file_id: f2, place: 0 },
      // Only French uses this one.
      { ...where, entry_id: c.id, field_id: photos, file_id: f4, place: 0 },
    ])
    .execute()
  await db.updateTable('files').set({ remove_at: null }).where('id', '=', f4).execute()
}

/** Every row of the language, as text, so that it can be compared. */
async function rowsOf(db: Database, language: string) {
  const all = {
    versions: await db.selectFrom('versions').selectAll().where('language', '=', language).execute(),
    texts: await db.selectFrom('texts').selectAll().where('language', '=', language).execute(),
    words: await db.selectFrom('words').selectAll().where('language', '=', language).execute(),
    links: await db.selectFrom('links').selectAll().where('language', '=', language).execute(),
    file_uses: await db.selectFrom('file_uses').selectAll().where('language', '=', language).execute(),
  }
  const text = Object.entries(all).map(([table, rows]) => [table, rows.map(each => JSON.stringify(each)).toSorted()])
  return Object.fromEntries(text) as Record<keyof typeof all, string[]>
}

/** The names of the entries, in order. */
const names = (items: Entry[]) => items.map(each => each.title).join(' ')

/** What people get to see in many ways. Nothing in here may depend on another language. */
async function looks(world: World) {
  const { owner, type, a, b, c, f1, f2 } = world
  const shapeOf = (shape: Partial<Shape>) => encodeURIComponent(JSON.stringify({ ...emptyShape, ...shape }))
  const list = async (shape: Partial<Shape> = {}) =>
    (await owner.ask('GET', `/entries?type=${type.id}&shape=${shapeOf(shape)}`)).json
  const byName = [{ field: 'name' }]
  const where = async (key: string, is: string, value?: unknown) =>
    names((await list({ conditions: [{ field: key, is, value } as never], sort: byName })).items)
  const mate = 'extra:link:mate'
  const groups = async (key: string) =>
    (await list({ group: { field: key }, sort: byName })).items.map((each: Entry & { group: unknown }) => [
      each.group,
      each.title,
    ])
  const opened = [a, b, c].map(async each => (await owner.ask('GET', `/entries/${each.id}`)).json)
  return {
    entries: await Promise.all(opened),
    list: await list({ sort: byName }),
    files: [(await owner.ask('GET', `/files/${f1}`)).json, (await owner.ask('GET', `/files/${f2}`)).json],
    conditions: {
      friendsAny: await where('friends', 'any_of', [b.id]),
      friendsOtherAny: await where('friends', 'any_of', [c.id]),
      friendsEmpty: await where('friends', 'empty'),
      friendsNotEmpty: await where('friends', 'not_empty'),
      mateEmpty: await where(mate, 'empty'),
      mateNotEmpty: await where(mate, 'not_empty'),
      mateAny: await where(mate, 'any_of', [b.id]),
      photosEmpty: await where('photos', 'empty'),
      photosNotEmpty: await where('photos', 'not_empty'),
      bodyEmpty: await where('body', 'empty'),
      bodyHello: await where('body', 'contains', 'hello'),
      bodyFrench: await where('body', 'contains', 'bonjour'),
    },
    sorted: names((await list({ sort: [{ field: 'friends' }, ...byName] })).items),
    sortedDown: names((await list({ sort: [{ field: 'friends', down: true }, ...byName] })).items),
    groupedByFriends: await groups('friends'),
    groupedByMate: await groups(mate),
  }
}

onBothEngines('languages', db => {
  test('do not change what is read or listed', async () => {
    const world = await setUp(db())
    const before = await looks(world)
    expect(before.conditions).toEqual({
      friendsAny: 'Alpha',
      friendsOtherAny: 'Bravo',
      friendsEmpty: 'Charlie',
      friendsNotEmpty: 'Alpha Bravo',
      mateEmpty: 'Bravo Charlie',
      mateNotEmpty: 'Alpha',
      mateAny: 'Alpha',
      photosEmpty: 'Charlie',
      photosNotEmpty: 'Alpha Bravo',
      bodyEmpty: 'Bravo Charlie',
      bodyHello: 'Alpha',
      bodyFrench: '',
    })
    // Alpha has Bravo, Bravo has Alpha first, and Charlie has nothing, so it is last.
    expect(before.sorted).toBe('Bravo Alpha Charlie')
    expect(before.files.map(each => each.uses.map((use: { title: string }) => use.title))).toEqual([
      ['Alpha'],
      ['Bravo'],
    ])

    await addFrench(world)
    expect(await looks(world)).toEqual(before)
  })

  test('are searched, and are named as those that link, in every language', async () => {
    const world = await setUp(db())
    const { owner, type, b, c } = world
    const search = async (text: string) => names((await owner.ask('GET', `/search?text=${text}`)).json.items as Entry[])
    const linkedFrom = async (entry: Entry) =>
      (await owner.ask('GET', `/entries/${entry.id}/linked-from`)).json.items.map(
        (each: { title: string; fields: string[] }) => `${each.title} ${each.fields.join('+')}`,
      )
    expect(await search('bonjour')).toBe('')
    expect(await linkedFrom(c)).toEqual(['Bravo Friends'])
    await addFrench(world)
    // French is only searched while the type shows languages and the place has French.
    expect(await search('bonjour')).toBe('')
    const on = async (value: boolean) =>
      expect(
        (await owner.ask('PATCH', `/types/${type.id}`, { marker: (await current()).marker, languages: value })).status,
      ).toBe(200)
    const current = async () => (await owner.ask('GET', `/types/${type.id}`)).json as EntryType
    const place = async (languages: string[]) =>
      expect((await owner.ask('PUT', '/languages', { languages, language: 'en' })).status).toBe(200)
    await place(['en', 'fr'])
    expect(await search('bonjour')).toBe('')
    await on(true)
    expect(await search('bonjour')).toBe('Alpha')
    expect(await search('deuxieme')).toBe('Bravo')
    expect(await search('hello')).toBe('Alpha')
    await on(false)
    expect(await search('bonjour')).toBe('')
    await on(true)
    await place(['en'])
    expect(await search('bonjour')).toBe('')
    await place(['en', 'fr'])
    expect(await search('bonjour')).toBe('Alpha')
    // One for each entry, whatever the language or the field.
    expect((await linkedFrom(c)).toSorted()).toEqual(['Alpha Friends+Mate', 'Bravo Friends'])
    expect((await linkedFrom(b)).toSorted()).toEqual(['Alpha Body+Friends+Mate', 'Charlie Friends'])
  })

  test('are left alone when the main language is saved, also when a field is emptied', async () => {
    const world = await setUp(db())
    const { owner, db: database, a, c, f1, f3, f4 } = world
    await addFrench(world)
    const before = await rowsOf(database, 'fr')
    const edit = async (entry: Entry, values: object, extra: object[] = []) => {
      const { status, json, codes } = await owner.ask('PATCH', `/entries/${entry.id}`, {
        ...{ marker: entry.marker, values },
        ...(extra.length ? { extra } : {}),
      })
      if (status !== 200) throw new Error(`Not changed: ${codes}`)
      return json as Entry
    }
    const look = async (entry: Entry) => (await owner.ask('GET', `/entries/${entry.id}`)).json as Entry
    const [mate, scan] = a.extra

    // Changed to other values.
    let now = await edit(a, { body: 'Plain', friends: [c.id], photos: [f1] }, [
      { id: mate!.id, value: [c.id] },
      { id: scan!.id, value: [f3] },
    ])
    expect(await rowsOf(database, 'fr')).toEqual(before)

    // Emptied.
    now = await edit(now, { body: null, friends: null, photos: null }, [
      { id: mate!.id, value: null },
      { id: scan!.id, value: null },
    ])
    expect(await rowsOf(database, 'fr')).toEqual(before)
    expect(await look(now)).toMatchObject({ values: { name: 'Alpha' }, files: [], linked: [] })

    // A file that French still uses is not put up for removal, and the job leaves it.
    const removeAt = async () =>
      Object.fromEntries(
        (await database.selectFrom('files').select(['id', 'remove_at']).execute()).map(each => [
          each.id,
          each.remove_at,
        ]),
      )
    const after = await removeAt()
    expect([f3, f4].map(each => after[each])).toEqual([null, null])
    // Nor is the one that main left, because French has it in a text.
    expect(after[f1]).toBeNull()
    await removeUnused(database, world.tools.files)
    expect(await database.selectFrom('files').select('id').where('id', 'in', [f1, f3, f4]).execute()).toHaveLength(3)

    // Another entry, whose only links and files are French.
    const other = await look(c)
    await edit(other, { year: '2002' })
    await edit(await look(c), { weight: null })
    expect(await rowsOf(database, 'fr')).toEqual(before)
  })

  test('are not put into the log when a field starts to run', async () => {
    const world = await setUp(db())
    const { owner, type, a, b, c } = world
    await addFrench(world)
    const fields = type.fields.map(each => ({ ...each, running: ['friends', 'photos', 'weight'].includes(each.key) }))
    const changed = await owner.ask('PATCH', `/types/${type.id}`, { marker: type.marker, fields })
    expect(changed.status).toBe(200)
    const said = async (entry: Entry, key: string) =>
      (await owner.ask('GET', `/entries/${entry.id}/log?field=${field(changed.json, key).id}`)).json.items.map(
        (each: { value?: unknown }) => each.value,
      )
    expect(await said(a, 'friends')).toEqual([[b.id]])
    expect(await said(b, 'friends')).toEqual([[a.id, c.id]])
    // Charlie only has links in French, which is not what the field says.
    expect(await said(c, 'friends')).toEqual([])
    expect(await said(a, 'photos')).toEqual([[world.f1, world.f3]])
    expect(await said(c, 'photos')).toEqual([])
    expect(await said(a, 'weight')).toEqual([3])
  })

  test('are not what entries are called when a field is converted, and are kept when it changes', async () => {
    const world = await setUp(db())
    const { owner, db: database, type, a } = world
    await addFrench(world)
    const convert = (key: string, kind: string, apply: boolean) =>
      owner.ask('POST', `/types/${type.id}/fields/${field(type, key).id}/convert`, {
        ...{ kind, apply, marker: type.marker },
      })
    const preview = await convert('year', 'number', false)
    expect(preview.json.conversion).toEqual({
      ...{ fits: 2, loses: 0, fails: 1 },
      examples: [{ entry: 'Alpha', value: 'long ago', loses: false }],
    })

    // What French said moves with the rest. Pictures can't be in a long text, so those stay in the old field.
    const { id } = field(type, 'body')
    const done = await convert('body', 'long_text', true)
    expect(done.status).toBe(200)
    const after = await rowsOf(database, 'fr')
    const texts = after.texts.map(each => JSON.parse(each) as { entry_id: string; field_id: string; text: string })
    expect(texts.map(each => [each.entry_id, each.field_id !== id, each.text.slice(0, 7)])).toEqual([
      [a.id, true, 'Bonjour'],
    ])
    expect(after.versions.some(each => each.includes('Deuxieme'))).toBe(true)
    const said = new Set(after.words.map(each => JSON.parse(each).text))
    expect([...said].toSorted()).toEqual(['alpha fr', 'bonjour pic bravo', 'charlie fr', 'deuxieme'])
  })

  test('are removed when an entry is deleted for good, and when a field is', async () => {
    const world = await setUp(db())
    const { owner, db: database, type, a, b } = world
    await addFrench(world)
    const left = async (entry: Entry) => {
      const [versions, texts, words, files] = await Promise.all(
        (['versions', 'texts', 'words', 'file_uses'] as const).map(table =>
          database
            .selectFrom(table)
            .select('entry_id')
            .where('entry_id', '=', entry.id)
            .where('language', '=', 'fr')
            .execute(),
        ),
      )
      const links = await database
        .selectFrom('links')
        .select('from_id')
        .where(eb => eb.or([eb('from_id', '=', entry.id), eb('to_id', '=', entry.id)]))
        .where('language', '=', 'fr')
        .execute()
      return [versions, texts, words, files, links].map(each => each!.length)
    }
    expect(await left(a)).toEqual([1, 1, 2, 2, 4])

    // A field has to be hidden first.
    const hidden = type.fields.map(each => ({ ...each, hidden: !each.title }))
    const hide = await owner.ask('PATCH', `/types/${type.id}`, { marker: type.marker, fields: hidden })
    let marker = hide.json.marker
    const forGood = async (key: string) => {
      const answer = await owner.ask('DELETE', `/types/${type.id}/fields/${field(type, key).id}?marker=${marker}`)
      expect(answer.status).toBe(204)
      marker = (await owner.ask('GET', `/types/${type.id}`)).json.marker
    }
    await forGood('body')
    expect(await left(a)).toEqual([1, 0, 1, 1, 3])
    await forGood('friends')
    expect(await left(a)).toEqual([1, 0, 1, 1, 1])
    await forGood('photos')
    expect(await left(a)).toEqual([1, 0, 1, 0, 1])
    // Only what French says in its title is left of Alpha and Bravo.
    expect(await left(b)).toEqual([1, 0, 0, 0, 0])

    await owner.ask('DELETE', `/entries/${a.id}`)
    expect((await owner.ask('POST', `/entries/${a.id}/delete-for-good`)).status).toBe(204)
    expect(await left(a)).toEqual([0, 0, 0, 0, 0])
    expect(await left(b)).toEqual([1, 0, 0, 0, 0])
  })

  test('make a file open to those who see an entry that uses it only in French, and go with it', async () => {
    const world = await setUp(db())
    const { owner, db: database, f4 } = world
    const viewer = await world.add('Vi', startingAccess.viewer)
    const secret = await owner.ask('POST', '/types', {
      ...{ name: 'Vault', plural: 'Vaults', icon: 'star', color: 'red', private: true },
      fields: [name, { name: 'Papers', kind: 'file', many: true }],
    })
    const kept = await world.file('kept')
    const entry = (await owner.ask('POST', '/entries', { type: secret.json.id, values: { name: 'Hush' } })).json
    await addFrench(world)
    const brand = (await database.selectFrom('types').select('brand_id').executeTakeFirstOrThrow()).brand_id
    await database
      .insertInto('file_uses')
      .values({
        ...{ brand_id: brand, entry_id: entry.id, language: 'fr', file_id: kept, place: 0 },
        field_id: secret.json.fields[1].id,
      })
      .execute()
    await database.updateTable('files').set({ remove_at: null }).where('id', '=', kept).execute()

    const status = (who: typeof owner, id: string) => who.ask('GET', `/files/${id}`).then(each => each.status)
    expect(await status(viewer, f4)).toBe(200)
    expect([await status(viewer, kept), await status(owner, kept)]).toEqual([404, 200])
    expect((await owner.ask('GET', `/files/${kept}`)).json.uses.map((each: { title: string }) => each.title)).toEqual([
      'Hush',
    ])
    expect(await usesOf(database, f4)).toHaveLength(1)

    expect((await owner.ask('POST', `/files/${kept}/delete-for-good`)).status).toBe(204)
    expect(await database.selectFrom('file_uses').select('file_id').where('file_id', '=', kept).execute()).toEqual([])
  })

  test('list one use for each place, however many languages say it', async () => {
    const world = await setUp(db())
    const { db: database, a, f1, f2 } = world
    const uses = async (file: string) =>
      (await usesOf(database, file)).map(each => `${each.entry === a.id ? 'A' : 'B'} ${each.field}`).toSorted()
    const body = ids(world).body
    const photos = field(world.type, 'photos').id
    const scan = a.extra[1]!.id
    expect(await uses(f1)).toEqual([`A ${body}`, `A ${photos}`, `A ${scan}`].toSorted())
    expect(await uses(f2)).toEqual([`B ${photos}`])

    await addFrench(world)
    expect(await uses(f1)).toEqual([`A ${body}`, `A ${photos}`, `A ${scan}`].toSorted())
    expect(await uses(f2)).toEqual([`B ${photos}`])
  })
})
