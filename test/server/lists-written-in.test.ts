// Linked entries in a list in another language, the "Written in" condition, and asking for a language that is not there.

import { expect, test } from 'vitest'
import type { EntryType } from '../../src/shared/types.ts'
import { writtenPart } from '../../src/shared/views.ts'
import { onBothEngines } from './engines.ts'
import { type Place, setUpDocs as setUp } from './lists-in-languages-tools.ts'

const byName = { sort: [{ field: 'name' }] }

onBothEngines('linked entries in a list in another language', db => {
  test('are called by their title in that language where their type has it, or else by the first', async () => {
    const { doc, list, write, banana, apple, harbour, quay, dock } = await setUp(db())
    await write(banana.id, 'fr', { friend: [harbour.id, quay.id, dock.id] })
    const titles = (items: Awaited<ReturnType<typeof list>>['items'], id: string) =>
      Object.fromEntries(items.find(each => each.id === id)!.linked.map(each => [each.id, each.title]))
    const fr = (await list(doc, byName, 'fr')).items
    // Harbour has a French title. Quay has none yet. Dock's type has French switched off, so its French title is not shown.
    expect(titles(fr, banana.id)).toEqual({ [harbour.id]: 'Port', [quay.id]: 'Quay', [dock.id]: 'Dock' })
    expect(titles(fr, apple.id)).toEqual({ [quay.id]: 'Quay' })
    const first = (await list(doc, byName)).items
    expect(titles(first, apple.id)).toEqual({ [harbour.id]: 'Harbour', [quay.id]: 'Quay', [dock.id]: 'Dock' })
    expect(titles(first, banana.id)).toEqual({})
  })

  test('are sorted by their French titles', async () => {
    const { doc, titles, write, banana, harbour } = await setUp(db())
    await write(banana.id, 'fr', { friend: [harbour.id] })
    // In French Banana's first link is Port, and Apple's is Quay.
    const sort = [{ field: 'friend' }, { field: 'name' }]
    expect((await titles(doc, { sort }, 'fr')).slice(0, 2)).toEqual(['Banana', 'Pomme'])
    expect(
      (await titles(doc, { sort: [{ field: 'friend', down: true }, { field: 'name' }] }, 'fr')).slice(0, 2),
    ).toEqual(['Pomme', 'Banana'])
    // In the first language only Apple has links.
    expect((await titles(doc, { sort })).at(0)).toBe('Apple')
  })

  test('are sorted by a title that is not shown in French when their type has French switched off', async () => {
    const { doc, titles, entry, write, harbour, quay, dock } = await setUp(db())
    for (const [title, target] of [
      ['Xa', dock],
      ['Yb', harbour],
      ['Zc', quay],
    ] as const) {
      const made = await entry(doc, title)
      await write(made.id, 'fr', { friend: [target.id] })
    }
    // Dock has "Quai caché" in French, which would sort after Port, but its type is not written in French now.
    const shape = {
      conditions: [{ field: 'friend', is: 'not_empty' } as never],
      sort: [{ field: 'friend' }, { field: 'name' }],
    }
    expect(await titles(doc, shape, 'fr')).toEqual(['Xa', 'Yb', 'Pomme', 'Zc'])
  })

  test('are grouped by what is linked in that language', async () => {
    const { doc, list, write, banana, harbour, quay } = await setUp(db())
    await write(banana.id, 'fr', { friend: [harbour.id] })
    // An entry with several links is in a group for each.
    const group = async (language?: string) => {
      const groups: Record<string, unknown[]> = {}
      for (const each of (await list(doc, { ...byName, group: { field: 'friend' } }, language)).items)
        groups[each.title] = [...(groups[each.title] ?? []), each.group]
      return groups
    }
    const fr = await group('fr')
    expect(fr.Banana).toEqual([harbour.id])
    expect(fr.Pomme).toEqual([quay.id])
    const first = await group()
    expect(first.Apple).toContain(harbour.id)
    expect(first.Banana).not.toContain(harbour.id)
  })
})

async function withMore(db: Parameters<typeof setUp>[0]) {
  const world = await setUp(db)
  const { doc, entry, write, key, retype, owner } = world
  // Only a translation of text that the entry has for itself.
  const eve = await entry(doc, 'Eve', {}, [{ name: 'Memo', kind: 'text', value: 'Hi' }])
  await write(eve.id, 'fr', {}, { extra: [{ id: eve.extra[0]!.id, value: 'Salut' }] })
  // Only a value in a field that varies for now.
  const fred = await entry(doc, 'Fred')
  await write(fred.id, 'fr', { code: 'X1' })
  // Only German.
  const greta = await entry(doc, 'Greta')
  await write(greta.id, 'de', { name: 'Grete' })
  const stop = async () => {
    const now = (await owner.ask('GET', `/types/${doc.id}`)).json as EntryType
    await retype(doc, {
      fields: now.fields.map(each => (each.id === key(doc, 'Code').id ? { ...each, perLanguage: false } : each)),
    })
  }
  return { ...world, eve, fred, greta, stop }
}

onBothEngines('"Written in" in a list', db => {
  const written = async (world: Place, is: string, value: string[], language?: string) =>
    world.titles(world.doc, { ...byName, conditions: [{ field: writtenPart, is, value } as never] }, language)

  test('counts text of its own in a field that varies, formatted text, and a translation of text it has for itself', async () => {
    const world = await withMore(db())
    expect(await written(world, 'any_of', ['fr'])).toEqual(['Apple', 'Banana', 'Damson', 'Eve', 'Fred'])
    expect(await written(world, 'none_of', ['fr'])).toEqual(['Cherry', 'Greta'])
    expect(await written(world, 'any_of', ['de'])).toEqual(['Greta'])
    expect(await written(world, 'any_of', ['fr', 'de'])).toEqual(['Apple', 'Banana', 'Damson', 'Eve', 'Fred', 'Greta'])
    expect(await written(world, 'none_of', ['fr', 'de'])).toEqual(['Cherry'])
    // Shown in French it is the same list of entries.
    expect(await written(world, 'none_of', ['fr'], 'fr')).toEqual(['Cherry', 'Greta'])
    expect(await written(world, 'any_of', ['fr'], 'de')).toEqual(['Apple', 'Banana', 'Damson', 'Eve', 'Fred'])
  })

  test('does not count what French kept for a field that stopped varying', async () => {
    const world = await withMore(db())
    await world.stop()
    expect(await written(world, 'any_of', ['fr'])).toEqual(['Apple', 'Banana', 'Damson', 'Eve'])
    expect(await written(world, 'none_of', ['fr'])).toEqual(['Cherry', 'Fred', 'Greta'])
    expect((await world.read(world.fred.id, 'fr')).translated).toEqual([])
  })

  test('always counts the first language', async () => {
    const world = await withMore(db())
    expect(await written(world, 'any_of', ['en'])).toHaveLength(7)
    expect(await written(world, 'none_of', ['en'])).toEqual([])
    expect(await written(world, 'none_of', ['en', 'fr'])).toEqual([])
    expect(await written(world, 'any_of', ['en', 'de'])).toHaveLength(7)
  })

  for (const stopped of [false, true])
    test(`agrees with the languages that an entry says it has${stopped ? ', after a field stopped varying' : ''}`, async () => {
      const world = await withMore(db())
      if (stopped) await world.stop()
      const { doc, list, read } = world
      for (const code of ['fr', 'de']) {
        const listed = (
          await list(doc, { ...byName, conditions: [{ field: writtenPart, is: 'any_of', value: [code] } as never] })
        ).items.map(each => each.id)
        for (const { id } of (await list(doc, byName)).items)
          expect(listed.includes(id), `${id} in ${code}`).toBe((await read(id)).translated!.includes(code))
      }
    })

  test('is refused for a type without languages and for a language that is not there', async () => {
    const { owner, plain, doc, asked } = await setUp(db())
    const none = await asked(plain, { conditions: [{ field: writtenPart, is: 'any_of', value: ['en'] } as never] })
    expect([none.status, none.codes]).toEqual([400, ['unknown_name conditions.0.field']])
    const unknown = await asked(doc, { conditions: [{ field: writtenPart, is: 'none_of', value: ['it'] } as never] })
    expect([unknown.status, unknown.codes]).toEqual([400, ['invalid_value conditions.0.value']])
    // Also mixed with a code that is there, and not as the sort or the group.
    const mixed = await asked(doc, { conditions: [{ field: writtenPart, is: 'any_of', value: ['fr', 'it'] } as never] })
    expect(mixed.status).toBe(400)
    const sorted = await asked(doc, { sort: [{ field: writtenPart }] })
    expect(sorted.status).toBe(400)
    const grouped = await asked(doc, { group: { field: writtenPart } })
    expect(grouped.status).toBe(400)
    const wrong = await asked(doc, { conditions: [{ field: writtenPart, is: 'contains', value: 'fr' } as never] })
    expect(wrong.status).toBe(400)
    expect((await owner.ask('GET', `/types/${doc.id}/parts`)).status).toBeLessThan(500)
  })
})

onBothEngines('the language of a list', db => {
  test('is refused for a language that is not there and for a type with one language, as for one entry', async () => {
    const { owner, doc, plain, asked, make, read } = await setUp(db())
    const rock = await make(plain, { name: 'Granite' })
    const one = async (path: string) => {
      const answer = await owner.ask('GET', path)
      return [answer.status, answer.codes]
    }
    const bad = [400, ['invalid_value language']]
    expect(await one(`/entries/${rock.id}?language=fr`)).toEqual(bad)
    expect(await one(`/entries/${rock.id}?language=it`)).toEqual(bad)
    for (const [type, code] of [
      [plain, 'fr'],
      [plain, 'it'],
      [doc, 'it'],
    ] as const) {
      const answer = await asked(type, {}, `&language=${code}`)
      expect([answer.status, answer.codes], `${type.name} ${code}`).toEqual(bad)
    }
    // The first language of a type is the same as none, even where it has only one.
    expect((await asked(plain, {}, '&language=en')).status).toBe(200)
    expect((await asked(doc, {}, '&language=en')).status).toBe(200)
    expect((await owner.ask('GET', `/types/${doc.id}/values?field=tags&language=it`)).codes).toEqual(bad[1])
    expect((await owner.ask('GET', `/types/${plain.id}/values?field=entry:added_by&language=fr`)).codes).toEqual(bad[1])
    expect(await read(rock.id)).toMatchObject({ title: 'Granite' })
  })
})
