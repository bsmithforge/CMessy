// Text in other languages that is not a name: notes and remarks, and the text fields an entry has for itself.

import { expect, test } from 'vitest'
import type { Entry } from '../../src/shared/entries.ts'
import type { LogItem } from '../../src/shared/log.ts'
import { onBothEngines } from './engines.ts'
import * as sample from './file-samples.ts'
import { upload } from './file-tools.ts'
import { makeType } from './history-tools.ts'
import { asked, setUp } from './translating-tools.ts'

onBothEngines('a note in other languages', db => {
  const note = async (world: Awaited<ReturnType<typeof setUp>>, entry: Entry, item: object) =>
    world.owner.ask('POST', `/entries/${entry.id}/log`, item)

  test('is written with its translations, which are merged when it is corrected', async () => {
    const world = await setUp(db())
    const entry = await world.make({ name: 'Hello' })
    const made = await note(world, entry, { text: 'Hello there', translations: { fr: { text: 'Bonjour' } } })
    expect(made.status).toBe(201)
    expect(made.json.translations).toEqual({ fr: { text: 'Bonjour' } })
    const change = (item: LogItem, body: object) =>
      world.owner.ask('PATCH', `/entries/${entry.id}/log/${item.id}`, { marker: item.marker, ...body })
    const more = await change(made.json, { translations: { de: { text: 'Hallo' } } })
    expect(more.json.translations).toEqual({ fr: { text: 'Bonjour' }, de: { text: 'Hallo' } })
    const less = await change(more.json, { translations: { fr: { text: '' } } })
    expect(less.json.translations).toEqual({ de: { text: 'Hallo' } })
    const read = (await world.owner.ask('GET', `/entries/${entry.id}/log`)).json.items[0] as LogItem
    expect(read.translations).toEqual({ de: { text: 'Hallo' } })
    // A note without any has no part for it.
    const plain = await note(world, entry, { text: 'Plain' })
    expect(plain.json).not.toHaveProperty('translations')
  })

  test('is refused a translation for a language that is not there', async () => {
    const world = await setUp(db())
    const entry = await world.make({ name: 'Hello' })
    const bad = await note(world, entry, { text: 'Hi', translations: { it: { text: 'Ciao' } } })
    expect(bad.codes).toEqual(['invalid_value translations.it'])
    const made = await note(world, entry, { text: 'Hi' })
    const refused = await world.owner.ask('PATCH', `/entries/${entry.id}/log/${made.json.id}`, {
      marker: made.json.marker,
      translations: { it: { text: 'Ciao' } },
    })
    expect(refused.codes).toEqual(['invalid_value translations.it'])
    expect((await note(world, entry, { text: 'Hi', translations: { fr: { name: 'x' } } })).status).toBe(400)
    expect(((await world.owner.ask('GET', `/entries/${entry.id}/log`)).json.items as LogItem[]).length).toBe(1)
  })

  test('can link only to the entries and files that the note itself has', async () => {
    const world = await setUp(db())
    const { owner } = world
    const entry = await world.make({ name: 'Hello' })
    const harbour = await world.make({ name: 'Harbour' })
    const quay = await world.make({ name: 'Quay' })
    const photo = await upload(world, owner, 'a.png', sample.png())
    const other = await upload(world, owner, 'b.png', sample.png())
    const text = `See [the harbour](entry:${harbour.id}) and ![a](file:${photo.id})`
    const good = await note(world, entry, {
      text,
      translations: { fr: { text: `Voir [le port](entry:${harbour.id}) et ![a](file:${photo.id})` } },
    })
    expect(good.status).toBe(201)
    // Fewer links are fine, and so is none.
    const fewer = await note(world, entry, { text, translations: { fr: { text: 'Voir le port' } } })
    expect(fewer.status).toBe(201)

    const codes = async (translations: object) => (await note(world, entry, { text, translations })).codes
    expect(await codes({ fr: { text: `Voir [le quai](entry:${quay.id})` } })).toEqual([
      'invalid_value translations.fr.text',
    ])
    expect(await codes({ de: { text: `![b](file:${other.id})` } })).toEqual(['invalid_value translations.de.text'])
    expect(await codes({ fr: { text: `[x](entry:${quay.id})` }, de: { text: `[x](entry:${quay.id})` } })).toEqual([
      'invalid_value translations.fr.text',
      'invalid_value translations.de.text',
    ])
    // The same when a note is corrected: the links are those of the note as it is then.
    const { json } = good
    const link = `[le quai](entry:${quay.id})`
    const patch = (body: object) =>
      owner.ask('PATCH', `/entries/${entry.id}/log/${json.id}`, { marker: json.marker, ...body })
    expect((await patch({ translations: { fr: { text: link } } })).codes).toEqual([
      'invalid_value translations.fr.text',
    ])
    const added = await patch({ text: `${text} and ${link}`, translations: { fr: { text: `Voir ${link}` } } })
    expect(added.status).toBe(200)
    expect(added.json.translations.fr.text).toBe(`Voir ${link}`)
  })

  test('keeps what it said before in "earlier" when it is corrected, translations too', async () => {
    const world = await setUp(db())
    const { owner } = world
    const entry = await world.make({ name: 'Hello' })
    const made = await note(world, entry, { text: 'First', translations: { fr: { text: 'Premier' } } })
    const item = made.json as LogItem
    const path = `/entries/${entry.id}/log/${item.id}`
    const second = await owner.ask('PATCH', path, {
      marker: item.marker,
      text: 'Second',
      translations: { fr: { text: 'Deuxième' } },
    })
    expect(second.json).toMatchObject({ text: 'Second', translations: { fr: { text: 'Deuxième' } } })
    expect(second.json.earlier).toHaveLength(1)
    expect(second.json.earlier[0]).toMatchObject({ text: 'First', translations: { fr: { text: 'Premier' } } })
    // Only the translation changes, and the one before is kept as well.
    const third = await owner.ask('PATCH', path, {
      marker: second.json.marker,
      translations: { fr: { text: 'Troisième' } },
    })
    expect(third.json.text).toBe('Second')
    expect(third.json.earlier.map((each: LogItem) => each.translations?.fr?.text)).toEqual(['Deuxième', 'Premier'])
    // Nothing changed, nothing kept.
    const same = await owner.ask('PATCH', path, {
      marker: third.json.marker,
      translations: { fr: { text: 'Troisième' } },
    })
    expect(same.json.earlier).toHaveLength(2)
  })

  test('is also written beside the value of a running field, as a remark', async () => {
    const { owner } = await setUp(db())
    const goat = await makeType(owner, {
      name: 'Goat',
      plural: 'Goats',
      fields: [
        { name: 'Name', kind: 'text', title: true },
        { name: 'Weight', kind: 'number', running: true },
      ],
    })
    const entry = (await owner.ask('POST', '/entries', { type: goat.id, values: { name: 'Juniper' } })).json as Entry
    const made = await owner.ask('POST', `/entries/${entry.id}/log`, {
      field: 'weight',
      value: 12,
      text: 'on the scales',
      translations: { fr: { text: 'sur la balance' } },
    })
    expect(made.status).toBe(201)
    expect(made.json).toMatchObject({ value: 12, translations: { fr: { text: 'sur la balance' } } })
    const bad = await owner.ask('POST', `/entries/${entry.id}/log`, {
      field: 'weight',
      value: 13,
      translations: { it: { text: 'x' } },
    })
    expect(bad.codes).toEqual(['invalid_value translations.it'])
  })
})

const extras = [
  { name: 'Memo', kind: 'text', value: 'Hello' },
  { name: 'Count', kind: 'number', value: 1 },
  { name: 'Story', kind: 'long_text', value: 'Once' },
]

onBothEngines('text that an entry has for itself, in other languages', db => {
  async function setUpExtras(db: Parameters<typeof setUp>[0]) {
    const world = await setUp(db)
    const answer = await world.owner.ask('POST', '/entries', {
      type: world.type.id,
      values: { name: 'Hello' },
      extra: extras,
    })
    expect(answer.status).toBe(201)
    const entry = answer.json as Entry
    const [memo, count, story] = entry.extra
    return { ...world, entry, memo: memo!, count: count!, story: story! }
  }
  const extraOf = (entry: Entry, id: string) => entry.extra.find(each => each.id === id)

  test('is stored as a translation when written in another language, and the original stays', async () => {
    const { save, read, entry, memo, story } = await setUpExtras(db())
    const done = await save(entry.id, {}, 'fr', { extra: [{ id: memo.id, value: 'Salut' }] })
    expect(extraOf(done, memo.id)).toMatchObject({ value: 'Salut' })
    expect(extraOf(await read(entry.id, 'fr'), memo.id)?.value).toBe('Salut')
    expect(extraOf(await read(entry.id), memo.id)?.value).toBe('Hello')
    expect(extraOf(await read(entry.id, 'en'), memo.id)?.value).toBe('Hello')
    // In a language that has none, there is nothing to show.
    expect(extraOf(await read(entry.id, 'de'), memo.id)).not.toHaveProperty('value')
    // Long text is the same.
    await save(entry.id, {}, 'fr', { extra: [{ id: story.id, value: 'Il était' }] })
    expect(extraOf(await read(entry.id, 'fr'), story.id)?.value).toBe('Il était')
    expect(extraOf(await read(entry.id), story.id)?.value).toBe('Once')
  })

  test('is taken away when it is written empty, and then the original shows', async () => {
    const { save, read, entry, memo } = await setUpExtras(db())
    await save(entry.id, {}, 'fr', { extra: [{ id: memo.id, value: 'Salut' }] })
    await save(entry.id, {}, 'fr', { extra: [{ id: memo.id, value: '' }] })
    expect(extraOf(await read(entry.id, 'fr'), memo.id)).not.toHaveProperty('value')
    expect(extraOf(await read(entry.id), memo.id)?.value).toBe('Hello')
    expect((await read(entry.id)).translated).toEqual([])
  })

  test('of a kind other than text is the same in every language, and changes for everyone', async () => {
    const { save, read, entry, count } = await setUpExtras(db())
    await save(entry.id, {}, 'fr', { extra: [{ id: count.id, value: 5 }] })
    for (const language of [undefined, 'en', 'fr', 'de'])
      expect(extraOf(await read(entry.id, language), count.id)?.value).toBe(5)
    expect((await read(entry.id)).translated).toEqual([])
  })

  test('that runs is a value of the entry, and is not translated', async () => {
    const { owner, save, read, entry } = await setUpExtras(db())
    const made = await owner.ask('POST', '/entries', {
      type: entry.type,
      values: { name: 'Two' },
      extra: [{ name: 'Mood', kind: 'text', running: true, value: 'Glad' }],
    })
    expect(made.status).toBe(201)
    const [mood] = made.json.extra
    // It is only changed in the log, in every language.
    const refused = await save(made.json.id, {}, 'fr', { extra: [{ id: mood.id, value: 'Content' }] }).catch(
      (error: Error) => error.message,
    )
    expect(String(refused)).toContain('is_running')
    expect(extraOf(await read(made.json.id, 'fr'), mood.id)?.value).toBe('Glad')
  })

  test('refuses the translation of a language that is not there', async () => {
    const { owner, entry, memo } = await setUpExtras(db())
    const answer = await owner.ask('PATCH', `/entries/${entry.id}?language=it`, {
      marker: entry.marker,
      extra: [{ id: memo.id, value: 'Ciao' }],
    })
    expect(answer.codes).toEqual(['invalid_value language'])
  })
})

onBothEngines('the languages an entry has text in', db => {
  test('lists the other languages that it has text of its own in, and not those with only shared values', async () => {
    const { make, read, save } = await setUp(db())
    const entry = await make({ name: 'Hello', code: 'A1' })
    expect((await read(entry.id)).translated).toEqual([])
    // What every language shares is in no language.
    await save(entry.id, { code: 'B2' }, 'fr')
    expect((await read(entry.id)).translated).toEqual([])
    expect((await read(entry.id, 'fr')).translated).toEqual([])
    await save(entry.id, { blurb: 'Un' }, 'fr')
    expect((await read(entry.id)).translated).toEqual(['fr'])
    expect((await read(entry.id, 'de')).translated).toEqual(['fr'])
    // In the order of the place's languages.
    await save(entry.id, { name: 'Hallo' }, 'de')
    expect((await read(entry.id)).translated).toEqual(['fr', 'de'])
    // Another entry is not touched by it.
    expect((await read((await make({ name: 'Other' })).id)).translated).toEqual([])
  })

  test('lists a language for text that the entry has for itself, until the translation is gone', async () => {
    const { owner, type, read, save } = await setUp(db())
    const made = await owner.ask('POST', '/entries', {
      type: type.id,
      values: { name: 'Hello' },
      extra: [{ name: 'Memo', kind: 'text', value: 'Hello' }],
    })
    const [memo] = made.json.extra
    const id = made.json.id as string
    expect((await read(id)).translated).toEqual([])
    await save(id, {}, 'fr', { extra: [{ id: memo.id, value: 'Salut' }] })
    expect((await read(id)).translated).toEqual(['fr'])
    await save(id, {}, 'fr', { extra: [{ id: memo.id, value: '' }] })
    expect((await read(id)).translated).toEqual([])
  })

  test('does not list a language whose only text was in a field that stopped varying', async () => {
    const { make, read, save, vary } = await setUp(db())
    const entry = await make({ name: 'Hello' })
    await save(entry.id, { blurb: 'Un' }, 'fr')
    expect((await read(entry.id)).translated).toEqual(['fr'])
    await vary('blurb', false)
    expect((await read(entry.id)).translated).toEqual([])
    // It is the shared value now, in every language.
    expect((await read(entry.id, 'fr')).values.blurb).toBe((await read(entry.id)).values.blurb)
    await vary('blurb', true)
    expect((await read(entry.id)).translated).toEqual(['fr'])
  })

  test('is not given for a type without languages', async () => {
    const { owner } = await setUp(db())
    const plain = await makeType(owner, {
      name: 'Plain',
      plural: 'Plains',
      fields: [{ name: 'Name', kind: 'text', title: true }],
    })
    const made = await owner.ask('POST', '/entries', { type: plain.id, values: { name: 'One' } })
    expect(made.json).not.toHaveProperty('translated')
    expect((await asked(owner, made.json.id, 'en')).json).not.toHaveProperty('translated')
  })
})
