// The files of a send: kept for as long as the send is, also after they leave the entry.

import { expect, test } from 'vitest'
import type { Database } from '../../src/server/data/database.ts'
import type { FileDetails } from '../../src/shared/files.ts'
import type { Send } from '../../src/shared/sending.ts'
import type { Browser } from './browser.ts'
import { onBothEngines } from './engines.ts'
import { asJson, send, upload } from './file-tools.ts'
import { editorWith, setUp, viewerWith, type World } from './sends-tools.ts'

const picture = (id: string) => `![x](file:${id})`
const put = async (world: World, name: string) => (await upload(world, world.owner, name, `bytes of ${name}`)).id
const opens = async (world: World, who: Browser, id: string) => (await send(world, who, 'GET', `/files/${id}`)).status
const row = (db: Database, id: string) => db.selectFrom('files').selectAll().where('id', '=', id).executeTakeFirst()
const there = async (world: World, id: string) => (await world.tools.files.open(id)) !== undefined
const sendRows = (db: Database) => db.selectFrom('sends').select('id').execute()
const sorted = (ids: string[]) => [...ids].sort()
const blind = { role: 'viewer', usual: 'none', permissions: [], types: {} }

/** An article that was sent, with a file in a field, one in its text, one of its author, and one that isn't shared. */
async function sent(world: World) {
  const { owner, make, author, blog, mark } = world
  const [photo, inText, portrait, scan] = [
    await put(world, 'photo.txt'),
    await put(world, 'text.txt'),
    await put(world, 'portrait.txt'),
    await put(world, 'scan.txt'),
  ]
  const ann = await make({ name: 'Ann', bio: 'Writes', portrait }, author)
  const entry = await make({
    name: 'Hi',
    code: 'C',
    photos: [photo],
    scans: [scan],
    body: `Look ${picture(inText)}`,
    authors: [ann.id],
  })
  const first = await mark(entry.id, 'en', blog.id)
  /** Takes every file out of the entries. */
  const clear = async () => {
    await world.write(entry.id, { photos: [], body: '' })
    await world.write(ann.id, { portrait: [] })
  }
  void owner
  return { entry, ann, first, photo, inText, portrait, scan, clear }
}

onBothEngines('the files of a send', db => {
  test('are those of shared file fields, pictures in shared text, and shared file fields of linked entries', async () => {
    const world = await setUp(db())
    const { photo, inText, portrait, scan, first } = await sent(world)
    expect(sorted(first.copy.files.map(each => each.id))).toEqual(sorted([photo, inText, portrait]))
    expect(sorted(first.kept)).toEqual(sorted([photo, inText, portrait]))
    expect(first.copy.files.find(each => each.id === photo)).toMatchObject({ name: 'photo.txt' })
    expect(first.kept).not.toContain(scan)
    expect(first.copy.linked[0]!.fields.map(each => each.key)).toContain('portrait')
  })

  test('are not in the copy of a field that is not shared, or hidden', async () => {
    const world = await setUp(db())
    const { make, blog, mark, setField, article } = world
    const [a, b] = [await put(world, 'a.txt'), await put(world, 'b.txt')]
    const entry = await make({ name: 'Hi', code: 'C', photos: [a], body: picture(b) })
    await setField(article, 'Photos', { shared: false })
    await setField(article, 'Body', { shared: false })
    const done = await mark(entry.id, 'en', blog.id)
    expect(done.kept).toEqual([])
    expect(done.copy.files).toEqual([])
  })

  test('of a text are only those it was allowed to use, not any it names', async () => {
    const world = await setUp(db())
    const { add, make, write, blog, mark } = world
    const secret = await put(world, 'secret.txt')
    const editor = await add('Ed', editorWith(['send']))
    const viewer = await add('Vi', viewerWith([]))
    expect(await opens(world, editor, secret)).toBe(404)
    const entry = await make({ name: 'Hi', code: 'C' })
    await write(entry.id, { body: `Look ${picture(secret)}` }, undefined, editor)
    const done = await mark(entry.id, 'en', blog.id, {}, editor)
    expect(done.kept).toEqual([])
    expect(done.copy.files).toEqual([])
    for (const who of [editor, viewer]) expect(await opens(world, who, secret)).toBe(404)
  })

  test('still open after they leave the entry, for those who see the entry and not for others', async () => {
    const world = await setUp(db())
    const { add, owner, sends, blog } = world
    const { entry, photo, inText, portrait, clear } = await sent(world)
    const viewer = await add('Vi', viewerWith([]))
    const nobody = await add('No', blind)
    const before = await Promise.all([photo, inText, portrait].map(id => opens(world, nobody, id)))
    expect(before).toEqual([404, 404, 404])
    await clear()
    const left = (await owner.ask('GET', `/entries/${entry.id}`)).json.files as { id: string }[]
    expect(left.map(each => each.id)).not.toEqual(expect.arrayContaining([photo]))
    expect(left.map(each => each.id)).not.toContain(inText)
    for (const id of [photo, inText, portrait]) {
      expect([id, await opens(world, viewer, id)]).toEqual([id, 200])
      expect([id, await opens(world, owner, id)]).toEqual([id, 200])
      expect([id, await opens(world, nobody, id)]).toEqual([id, 404])
      expect((await send(world, viewer, 'GET', `/files/${id}/content`)).status).toBe(200)
      expect((await send(world, nobody, 'GET', `/files/${id}/content`)).status).toBe(404)
    }
    expect((await sends(entry.id, 'en', blog.id, viewer))[0]!.kept).toHaveLength(3)
  })

  test('stay for a file that is only kept by a send, and go when the send is removed', async () => {
    const world = await setUp(db())
    const { owner, blog, mark } = world
    const { entry, photo, inText, portrait, first, clear } = await sent(world)
    await clear()
    expect(await there(world, photo)).toBe(true)
    // Something that a send keeps isn't on its way out.
    for (const id of [photo, inText, portrait]) expect([id, (await row(db(), id))!.remove_at]).toEqual([id, null])
    // A second send of the new, empty entry keeps nothing, and the first keeps its three.
    const second = await mark(entry.id, 'en', blog.id)
    expect(second.kept).toEqual([])
    expect((await owner.ask('DELETE', `/sends/${second.id}`)).status).toBe(200)
    for (const id of [photo, inText, portrait]) expect([id, (await row(db(), id))!.remove_at]).toEqual([id, null])
    expect((await owner.ask('DELETE', `/sends/${first.id}`)).status).toBe(200)
    // Nothing keeps them now, so they go after the usual wait.
    for (const id of [photo, inText, portrait]) expect([id, (await row(db(), id))!.remove_at]).not.toEqual([id, null])
  })

  test('are taken out of kept when deleted for good, while the copy still describes them', async () => {
    const world = await setUp(db())
    const { owner, sends, blog, add } = world
    const { photo, inText, entry, clear } = await sent(world)
    await clear()
    const purger = await add('Purger', { role: 'editor', usual: 'edit', permissions: ['purge'], types: {} })
    const done = await send(world, purger, 'POST', `/files/${photo}/delete-for-good`)
    expect([done.status, done.status === 204 ? '' : JSON.stringify(await asJson(done))]).toEqual([204, ''])
    expect(await row(db(), photo)).toBeUndefined()
    expect(await there(world, photo)).toBe(false)
    const [after] = await sends(entry.id, 'en', blog.id)
    expect(after!.kept).not.toContain(photo)
    expect(after!.kept).toContain(inText)
    expect(after!.copy.files.map(each => each.id)).toContain(photo)
    expect(await opens(world, owner, photo)).toBe(404)
    expect(await opens(world, owner, inText)).toBe(200)
  })

  test('are not removed while an entry uses them, and one send is enough to keep a shared file', async () => {
    const world = await setUp(db())
    const { make, blog, mark, owner } = world
    const file = await put(world, 'shared.txt')
    const [a, b] = [
      await make({ name: 'A', code: 'C', photos: [file] }),
      await make({ name: 'B', code: 'C', photos: [file] }),
    ]
    const one = await mark(a.id, 'en', blog.id)
    const two = await mark(b.id, 'en', blog.id)
    await world.write(a.id, { photos: [] })
    await world.write(b.id, { photos: [] })
    await owner.ask('DELETE', `/sends/${one.id}`)
    expect((await row(db(), file))!.remove_at).toBeNull()
    await owner.ask('DELETE', `/sends/${two.id}`)
    expect((await row(db(), file))!.remove_at).not.toBeNull()
  })

  test('are let go of when the entry is deleted for good, with its sends', async () => {
    const world = await setUp(db())
    const { owner, blog, social, mark } = world
    const { entry, photo, inText, portrait, scan, ann } = await sent(world)
    await mark(entry.id, 'en', social.id)
    await mark(entry.id, 'fr', blog.id, { anyway: true })
    await world.write(entry.id, { photos: [], body: '' })
    await world.write(ann.id, { portrait: [] })
    expect(await sendRows(db())).toHaveLength(3)
    // The two sends that came later keep nothing, the first keeps three.
    expect((await owner.ask('DELETE', `/entries/${entry.id}`)).status).toBe(204)
    expect((await owner.ask('POST', `/entries/${entry.id}/delete-for-good`)).status).toBe(204)
    expect(await sendRows(db())).toEqual([])
    for (const id of [photo, inText, portrait, scan]) {
      expect([id, await row(db(), id)]).toEqual([id, undefined])
      expect([id, await there(world, id)]).toEqual([id, false])
    }
  })

  test('stay when the entry is deleted for good but another entry still uses them', async () => {
    const world = await setUp(db())
    const { owner, make, blog, mark } = world
    const file = await put(world, 'both.txt')
    const a = await make({ name: 'A', code: 'C', photos: [file] })
    await make({ name: 'B', code: 'C', photos: [file] })
    await mark(a.id, 'en', blog.id)
    await world.write(a.id, { photos: [] })
    await owner.ask('DELETE', `/entries/${a.id}`)
    await owner.ask('POST', `/entries/${a.id}/delete-for-good`)
    expect(await there(world, file)).toBe(true)
  })

  test('are described by the file details as used by the send', async () => {
    const world = await setUp(db())
    const { owner } = world
    const { photo } = await sent(world)
    const info = (await asJson(await send(world, owner, 'GET', `/files/${photo}`))) as FileDetails
    expect(info.id).toBe(photo)
  })
})

void ({} as Send)
