// Writing the same entry in more than one language: the addresses, what is shared, and the markers.

import { expect, test } from 'vitest'
import type { EntryType } from '../../src/shared/types.ts'
import { setUpInstall } from './browser.ts'
import { onBothEngines } from './engines.ts'
import { makeType } from './history-tools.ts'
import { asked, fields, setUp, type World } from './translating-tools.ts'

onBothEngines('the languages of a place', db => {
  test('start with one, and are set in order with canonical codes', async () => {
    const { owner } = await setUpInstall(db())
    expect((await owner.ask('GET', '/languages')).json).toEqual({ languages: ['en'], language: 'en' })
    expect((await owner.ask('GET', '/session')).json).toMatchObject({ languages: ['en'], language: 'en' })
    const set = await owner.ask('PUT', '/languages', { languages: ['pt-br', 'en', 'FR'], language: 'EN' })
    expect(set.json).toEqual({ languages: ['pt-BR', 'en', 'fr'], language: 'en' })
    expect((await owner.ask('GET', '/languages')).json).toEqual(set.json)
    expect((await owner.ask('GET', '/session')).json).toMatchObject(set.json)
  })

  test('are refused when they are not codes, are there twice or leave out the default', async () => {
    const { owner } = await setUpInstall(db())
    const codes = async (languages: string[], language: string) =>
      (await owner.ask('PUT', '/languages', { languages, language })).codes
    expect(await codes(['en', 'french'], 'en')).toEqual(['invalid_value languages.1'])
    expect(await codes(['en', 'fr', 'fr'], 'en')).toEqual(['already_exists languages'])
    expect(await codes(['en', 'fr'], 'de')).toEqual(['invalid_value language'])
    expect((await owner.ask('PUT', '/languages', { languages: ['en'], language: 'en', more: 1 })).status).toBe(400)
    expect((await owner.ask('GET', '/languages')).json).toEqual({ languages: ['en'], language: 'en' })
  })

  test('can be changed only by those who may change types, and are seen by everyone', async () => {
    const { add } = await setUpInstall(db())
    const viewer = await add('Vi')
    const editor = await add('Ed', { role: 'admin', usual: 'edit', types: {}, permissions: [] })
    const maker = await add('Kim', { role: 'admin', usual: 'view', types: {}, permissions: ['types'] })
    const body = { languages: ['en', 'fr'], language: 'en' }
    for (const who of [viewer, editor])
      expect((await who.ask('PUT', '/languages', body)).codes).toEqual(['not_allowed'])
    expect((await viewer.ask('GET', '/languages')).json).toEqual({ languages: ['en'], language: 'en' })
    expect((await maker.ask('PUT', '/languages', body)).status).toBe(200)
    expect((await viewer.ask('GET', '/languages')).json).toEqual(body)
    expect((await viewer.ask('GET', '/session')).json).toMatchObject(body)
  })

  test('are written into the activity when they change, and not when they stay as they are', async () => {
    const { owner } = await setUpInstall(db())
    const said = async () =>
      (await owner.ask('GET', '/activity')).json.items.filter(
        (each: { action: string; changed?: string[] }) =>
          each.action === 'settings_changed' && each.changed?.includes('languages'),
      ).length
    expect(await said()).toBe(0)
    await owner.ask('PUT', '/languages', { languages: ['en'], language: 'en' })
    expect(await said()).toBe(0)
    await owner.ask('PUT', '/languages', { languages: ['en', 'fr'], language: 'en' })
    expect(await said()).toBe(1)
    await owner.ask('PUT', '/languages', { languages: ['fr', 'en'], language: 'fr' })
    expect(await said()).toBe(2)
  })

  test('cannot lose the first language of a type, and bring their text back when they are added again', async () => {
    const world = await setUp(db())
    const { owner, type, make, save, read } = world
    const entry = await make({ name: 'Hello', blurb: 'One' })
    await save(entry.id, { name: 'Bonjour', blurb: 'Un' }, 'fr')
    // German is the first language of this type, so it can't go.
    await owner.ask('PUT', '/languages', { languages: ['en', 'fr', 'de'], language: 'en' })
    const german = await makeTypeFirstIn(world, 'de')
    expect((await owner.ask('PUT', '/languages', { languages: ['en', 'fr'], language: 'en' })).codes).toEqual([
      'invalid_value languages',
    ])
    expect(german.language).toBe('de')

    // French is only a second language, so it can.
    expect((await owner.ask('PUT', '/languages', { languages: ['en', 'de'], language: 'en' })).status).toBe(200)
    expect((await asked(owner, entry.id, 'fr')).codes).toEqual(['invalid_value language'])
    expect((await asked(owner, entry.id, 'fr')).status).toBe(400)
    expect(await read(entry.id)).toMatchObject({ title: 'Hello', values: { blurb: 'One' } })
    await owner.ask('PUT', '/languages', { languages: ['en', 'fr', 'de'], language: 'en' })
    expect(await read(entry.id, 'fr')).toMatchObject({ title: 'Bonjour', values: { blurb: 'Un' } })
    expect(type.id).toBeTruthy()
  })
})

/** Another type, which is first written in that language. */
async function makeTypeFirstIn(world: World, language: string) {
  return makeType(world.owner, { name: 'Dok', plural: 'Doks', language, fields: [fields[0]] })
}

onBothEngines('the language of a type', db => {
  test('starts as the default of the place, and must be one of the place', async () => {
    const { owner, type } = await setUp(db())
    expect(type).toMatchObject({ languages: true, language: 'en' })
    const bad = await owner.ask('POST', '/types', {
      ...{ name: 'Z', plural: 'Zs', icon: 'star', color: 'green', private: false },
      fields: [fields[0]],
      language: 'it',
    })
    expect(bad.codes).toEqual(['invalid_value language'])
    const off = await makeType(owner, { name: 'Plain', plural: 'Plains', fields: [fields[0]] })
    expect(off).toMatchObject({ languages: false, language: 'en' })
  })

  test('can change until an entry has text in the new one', async () => {
    const { owner, type, make, save, retype } = await setUp(db())
    const entry = await make({ name: 'Hello' })
    expect((await retype({ language: 'it' })).codes).toEqual(['invalid_value language'])
    await save(entry.id, { name: 'Bonjour' }, 'fr')
    expect((await retype({ language: 'fr' })).codes).toEqual(['already_exists language'])
    expect(((await owner.ask('GET', `/types/${type.id}`)).json as EntryType).language).toBe('en')
    // German has nothing yet.
    const answer = await retype({ language: 'de' })
    expect(answer.status).toBe(200)
    expect(answer.json.language).toBe('de')
  })

  test('is sent back as it was read, with the field settings that cannot be changed left alone', async () => {
    const { retype, type, owner } = await setUp(db())
    const title = type.fields[0]!
    expect(title.perLanguage).toBe(true)
    expect(type.fields.map(each => each.perLanguage)).toEqual([true, false, true, true])
    const sent = type.fields.map(each => (each.title ? { ...each, perLanguage: false } : each))
    const answer = await retype({ fields: sent })
    expect(answer.status).toBe(200)
    expect(answer.json.fields[0].perLanguage).toBe(true)
    const running = await retype({
      fields: [...answer.json.fields, { name: 'Mood', kind: 'text', running: true, perLanguage: true }],
    })
    expect(running.status).toBe(200)
    expect(running.json.fields.at(-1).perLanguage).toBe(false)
    expect((await owner.ask('GET', `/types/${type.id}`)).json.fields.at(-1).perLanguage).toBe(false)
  })
})
