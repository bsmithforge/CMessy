// A list shown in another language: its values, titles, filters, sorting, grouping and linked entries.

import { expect, test } from 'vitest'
import { onBothEngines } from './engines.ts'
import { type Place, setUpDocs as setUp } from './lists-in-languages-tools.ts'

const byName = { sort: [{ field: 'name' }] }
const one = async (world: Place, title: string, language?: string) =>
  (await world.list(world.doc, byName, language)).items.find(each => each.title === title || each.id === title)!

onBothEngines('a list in another language', db => {
  test('reads the values of that language, and the first language is unchanged', async () => {
    const world = await setUp(db())
    const { doc, list, apple, banana, cherry, damson, happy, sad } = world
    const fr = (await list(doc, byName, 'fr')).items
    const of = (id: string) => fr.find(each => each.id === id)!
    expect(fr.map(each => each.id)).toEqual([banana.id, cherry.id, damson.id, apple.id])
    expect(of(apple.id).values).toMatchObject({ note: 'note pomme', mood: sad.id, tags: ['rouge'], serial: 'S1' })
    // Empty where French has none, also when English has a value. What is shared is the same.
    expect(of(damson.id).values).not.toHaveProperty('note')
    expect(of(cherry.id).values).not.toHaveProperty('note')
    expect(of(banana.id).values).toMatchObject({ note: 'note banane', serial: 'S2' })
    expect(of(banana.id).values).not.toHaveProperty('mood')
    expect(of(banana.id).values).not.toHaveProperty('tags')
    // Text that an entry has for itself shows its translation.
    expect(of(apple.id).extra[0]).toMatchObject({ name: 'Memo', value: 'Salut' })

    const first = await list(doc, byName)
    const english = (await one(world, 'Apple')).values
    expect(english).toMatchObject({ note: 'apple note', mood: happy.id, tags: ['red'] })
    expect(first.items.find(each => each.id === apple.id)!.extra[0]).toMatchObject({ value: 'Hello' })
    expect(await list(doc, byName, 'en')).toEqual(first)
    // Another language with nothing written in it shows nothing of its own, not the French or the English.
    const de = (await list(doc, byName, 'de')).items
    expect(de.every(each => !('note' in each.values))).toBe(true)
    expect(de.find(each => each.id === apple.id)!.extra[0]).not.toHaveProperty('value')
  })

  test('calls an entry by its title in that language, or else by the first and says so', async () => {
    const { doc, list, apple, banana, cherry } = await setUp(db())
    const items = (await list(doc, byName, 'fr')).items
    expect(items.map(each => each.title)).toEqual(['Banana', 'Cherry', 'Damson', 'Pomme'])
    expect(items.map(each => each.titleIn)).toEqual(['en', 'en', 'en', undefined])
    expect(items.at(-1)).not.toHaveProperty('titleIn')
    expect(items.at(-1)!.id).toBe(apple.id)
    for (const each of (await list(doc, byName)).items) expect(each).not.toHaveProperty('titleIn')
    expect([banana.id, cherry.id]).toEqual(items.slice(0, 2).map(each => each.id))
  })

  test('sorts and filters titles by what is shown', async () => {
    const { doc, titles } = await setUp(db())
    expect(await titles(doc, { sort: [{ field: 'name', down: true }] }, 'fr')).toEqual([
      'Pomme',
      'Damson',
      'Cherry',
      'Banana',
    ])
    expect(await titles(doc, { sort: [{ field: 'name', down: true }] })).toEqual([
      'Damson',
      'Cherry',
      'Banana',
      'Apple',
    ])
    const where = async (is: string, value: string, language?: string) =>
      titles(doc, { ...byName, conditions: [{ field: 'name', is, value } as never] }, language)
    expect(await where('is', 'Pomme', 'fr')).toEqual(['Pomme'])
    expect(await where('is', 'Apple', 'fr')).toEqual([])
    expect(await where('is', 'Apple')).toEqual(['Apple'])
    expect(await where('is', 'Pomme')).toEqual([])
    // Fallen back: Banana is called Banana in French as well.
    expect(await where('is', 'Banana', 'fr')).toEqual(['Banana'])
    expect(await where('starts_with', 'Po', 'fr')).toEqual(['Pomme'])
    expect(await where('starts_with', 'Ban', 'fr')).toEqual(['Banana'])
    expect(await where('starts_with', 'Po')).toEqual([])
    expect(await where('contains', 'omm', 'fr')).toEqual(['Pomme'])
    expect(await where('contains', 'anan', 'fr')).toEqual(['Banana'])
    expect(await where('contains', 'omm')).toEqual([])
    expect(await where('contains', 'pple', 'fr')).toEqual([])
  })

  test('filters, sorts and groups by what varies in that language', async () => {
    const { owner, doc, titles, list, happy, sad, quay, harbour } = await setUp(db())
    const where = async (field: string, is: string, value?: unknown, language = 'fr') =>
      titles(doc, { ...byName, conditions: [{ field, is, value } as never] }, language)
    // Text
    expect(await where('note', 'contains', 'pomme')).toEqual(['Pomme'])
    expect(await where('note', 'contains', 'banane')).toEqual(['Banana'])
    expect(await where('note', 'contains', 'apple')).toEqual([])
    expect(await where('note', 'contains', 'apple', 'en')).toEqual(['Apple'])
    expect(await where('note', 'empty')).toEqual(['Cherry', 'Damson'])
    expect(await where('note', 'empty', undefined, 'en')).toEqual(['Cherry'])
    expect(await where('note', 'is', 'note banane')).toEqual(['Banana'])
    expect(await where('note', 'starts_with', 'note')).toEqual(['Banana', 'Pomme'])
    expect(await titles(doc, { sort: [{ field: 'note' }, { field: 'name' }] }, 'fr')).toEqual([
      'Banana',
      'Pomme',
      'Cherry',
      'Damson',
    ])
    expect(await titles(doc, { sort: [{ field: 'note' }, { field: 'name' }] })).toEqual([
      'Apple',
      'Banana',
      'Damson',
      'Cherry',
    ])
    // Shared text
    expect(await where('serial', 'is', 'S2')).toEqual(['Banana'])
    // Choice
    expect(await where('mood', 'any_of', [sad.id])).toEqual(['Pomme'])
    expect(await where('mood', 'any_of', [happy.id])).toEqual([])
    expect(await where('mood', 'any_of', [happy.id], 'en')).toEqual(['Apple', 'Banana'])
    expect(await where('mood', 'empty')).toEqual(['Banana', 'Cherry', 'Damson'])
    expect(await titles(doc, { sort: [{ field: 'mood' }, { field: 'name' }] }, 'fr')).toEqual([
      'Pomme',
      'Banana',
      'Cherry',
      'Damson',
    ])
    // Tags
    expect(await where('tags', 'any_of', ['rouge'])).toEqual(['Pomme'])
    expect(await where('tags', 'any_of', ['red'])).toEqual([])
    expect(await where('tags', 'any_of', ['red'], 'en')).toEqual(['Apple'])
    expect(await where('tags', 'any_of', ['yellow'])).toEqual([])
    // A link
    expect(await where('friend', 'any_of', [quay.id])).toEqual(['Pomme'])
    expect(await where('friend', 'any_of', [harbour.id])).toEqual([])
    expect(await where('friend', 'any_of', [harbour.id], 'en')).toEqual(['Apple'])
    expect(await where('friend', 'empty')).toEqual(['Banana', 'Cherry', 'Damson'])
    // Formatted text: only Apple and Damson have French
    expect(await where('body', 'empty')).toEqual(['Banana', 'Cherry'])
    expect(await where('body', 'not_empty')).toEqual(['Damson', 'Pomme'])
    expect(await where('body', 'not_empty', undefined, 'en')).toEqual(['Apple'])
    expect(await where('body', 'contains', 'corps')).toEqual(['Damson', 'Pomme'])
    expect(await where('body', 'contains', 'prune')).toEqual(['Damson'])
    expect(await where('body', 'contains', 'body')).toEqual([])

    // Groups
    const groups = async (field: string, language?: string) =>
      (await list(doc, { ...byName, group: { field } }, language)).items.map(each => `${each.title}:${each.group}`)
    expect(await groups('tags', 'fr')).toContain('Pomme:rouge')
    expect(await groups('tags', 'fr')).not.toContain('Apple:red')
    expect(await groups('tags')).toContain('Apple:red')
    expect(await groups('mood', 'fr')).toContain(`Pomme:${sad.id}`)
    expect(await groups('mood')).toContain(`Apple:${happy.id}`)
    expect(await groups('note', 'fr')).toContain('Pomme:note pomme')
    expect(await groups('note', 'fr')).toContain('Cherry:null')
    // Tags to choose from
    const values = async (language?: string) =>
      (
        await owner.ask('GET', `/types/${doc.id}/values?field=tags${language ? `&language=${language}` : ''}`)
      ).json.items.map((each: { value: string }) => each.value)
    expect(await values('fr')).toEqual(['rouge'])
    expect((await values()).sort()).toEqual(['red', 'yellow'])
    expect(await values('en')).toEqual(await values())
  })
})
