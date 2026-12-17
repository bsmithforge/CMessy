// The logo of the place: what is accepted, who sees it, and when its file is deleted.

import { cpSync, existsSync, readdirSync, rmSync } from 'node:fs'
import { expect, test } from 'vitest'
import { removeUnused } from '../../src/server/actions/files.ts'
import { makeBackup, restoreBackup } from '../../src/server/backup.ts'
import { openFolder, places } from '../../src/server/data/folder.ts'
import { startingAccess } from '../../src/shared/access.ts'
import { type Browser, folderOf, openBrowser, setUpInstall } from './browser.ts'
import { onBothEngines } from './engines.ts'
import * as sample from './file-samples.ts'
import { asJson, send, upload } from './file-tools.ts'
import { temporaryFolder } from './temporary.ts'

const strict =
  "default-src 'none'; img-src 'self'; media-src 'self'; object-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'"
const manager = { ...startingAccess.viewer, permissions: ['settings' as const] }
type Install = Awaited<ReturnType<typeof setUpInstall>>

const setLogo = async (install: Install, who: Browser, data: Buffer | string) => {
  const answer = await send(install, who, 'PUT', '/brand/logo', data as BodyInit)
  return { status: answer.status, json: await asJson(answer) }
}
const logoOf = async (who: Browser): Promise<string | null> => (await who.ask('GET', '/brand')).json.logo
const idOf = (address: string) => address.split('/').at(-1)!
const logoAt = (install: Install, id: string, headers: Record<string, string> = {}) =>
  send(install, openBrowser(install.app), 'GET', `/logo/${id}`, undefined, headers)
const stored = (install: Install) => {
  const { files, uploads } = places(folderOf(install.tools))
  const found = existsSync(files)
    ? readdirSync(files, { recursive: true, withFileTypes: true })
        .filter(each => each.isFile())
        .map(each => each.name)
    : []
  return { found: found.sort(), uploads: readdirSync(uploads) }
}

onBothEngines('the logo', db => {
  const rows = () => db().selectFrom('files').select(['id', 'remove_at']).execute()

  test('can be a PNG, JPEG, WebP, AVIF or GIF, and is shown to everyone', async () => {
    const install = await setUpInstall(db())
    const { owner, app } = install
    const pictures: [string, Buffer][] = [
      ['image/png', sample.png()],
      ['image/jpeg', sample.jpeg()],
      ['image/webp', sample.webp()],
      ['image/avif', sample.avif()],
      ['image/gif', sample.gif()],
    ]
    for (const [type, data] of pictures) {
      const { status, json } = await setLogo(install, owner, data)
      expect([type, status]).toEqual([type, 200])
      expect(json.logo).toMatch(/^\/api\/v1\/logo\/[\w-]+$/)
      const shown = await logoAt(install, idOf(json.logo))
      expect([type, shown.status]).toEqual([type, 200])
      expect(shown.headers.get('content-type')).toBe(type)
      expect(Buffer.from(await shown.arrayBuffer())).toEqual(data)
      expect(await logoOf(owner)).toBe(json.logo)
    }
    // Each is the logo of the place, for those who are signed in and those who are not.
    const look = (await openBrowser(app).ask('GET', '/session')).json.look
    expect(look).toEqual({ color: null, logo: await logoOf(owner) })
    expect((await owner.ask('GET', '/session')).json.look.logo).toBe(look.logo)
  })

  test('is sent with a long life, a mark for the browser, and the strict policy of files', async () => {
    const install = await setUpInstall(db())
    const { json } = await setLogo(install, install.owner, sample.png())
    const id = idOf(json.logo)
    const shown = await logoAt(install, id)
    expect(shown.headers.get('cache-control')).toBe('public, max-age=31536000, immutable')
    expect(shown.headers.get('etag')).toMatch(/^"[0-9a-f]{64}"$/)
    expect(shown.headers.get('content-security-policy')).toBe(strict)
    expect(shown.headers.get('x-content-type-options')).toBe('nosniff')
    expect(shown.headers.get('content-disposition')).toMatch(/^inline/)
    expect(shown.headers.get('set-cookie')).toBeNull()
    const again = await logoAt(install, id, { 'if-none-match': shown.headers.get('etag')! })
    expect(again.status).toBe(304)
    expect((await send(install, openBrowser(install.app), 'HEAD', `/logo/${id}`)).status).toBe(200)
    // The rest of the app keeps its own policy.
    expect((await install.owner.ask('GET', '/brand')).headers.get('content-security-policy')).not.toBe(strict)
  })

  test('is refused when it is not a picture, or too large, and nothing is left', async () => {
    const install = await setUpInstall(db())
    const { owner } = install
    const files = await rows()
    const refused: [string, Buffer | string, number][] = [
      ['an SVG', sample.svg(), 400],
      ['a PDF', sample.pdf(), 400],
      ['text', sample.text(), 400],
      ['a web page', sample.html(), 400],
      ['a program', sample.exe(), 400],
      ['nothing', '', 400],
      ['one byte too many', Buffer.concat([sample.png(), Buffer.alloc(1024 * 1024 - sample.png().length + 1)]), 413],
      ['much too many', Buffer.concat([sample.png(), Buffer.alloc(3 * 1024 * 1024)]), 413],
    ]
    for (const [what, data, status] of refused) {
      const answer = await setLogo(install, owner, data)
      expect([what, answer.status]).toEqual([what, status])
      expect(await logoOf(owner), what).toBeNull()
      expect(await rows(), what).toEqual(files)
      expect(stored(install), what).toEqual({ found: [], uploads: [] })
    }
    // The largest that is allowed.
    const big = Buffer.concat([sample.png(), Buffer.alloc(1024 * 1024 - sample.png().length)])
    expect((await setLogo(install, owner, big)).status).toBe(200)
  })

  test('keeps the one it has when a new one is refused', async () => {
    const install = await setUpInstall(db())
    const { json } = await setLogo(install, install.owner, sample.png())
    expect((await setLogo(install, install.owner, sample.svg())).status).toBe(400)
    expect(await logoOf(install.owner)).toBe(json.logo)
    expect((await logoAt(install, idOf(json.logo))).status).toBe(200)
    expect(stored(install).found).toHaveLength(1)
  })

  test('is deleted with the job that removes files, once it is replaced or taken away', async () => {
    const install = await setUpInstall(db())
    const { owner, tools } = install
    const first = idOf((await setLogo(install, owner, sample.png(1, 1))).json.logo)
    const second = idOf((await setLogo(install, owner, sample.png(2, 2))).json.logo)
    expect(stored(install).found.sort()).toEqual([first, second].sort())
    // The one before is not shown any more, and the one in use stays however often the job runs.
    expect((await logoAt(install, first)).status).toBe(404)
    for (let i = 0; i < 3; i++) {
      await removeUnused(db(), tools.files)
      expect(stored(install).found).toEqual([second])
      expect((await rows()).map(each => each.id)).toEqual([second])
      expect((await logoAt(install, second)).status).toBe(200)
    }
    expect((await rows())[0]!.remove_at).toBeNull()

    expect((await owner.ask('DELETE', '/brand/logo')).status).toBe(204)
    expect(await logoOf(owner)).toBeNull()
    expect((await logoAt(install, second)).status).toBe(404)
    await removeUnused(db(), tools.files)
    await removeUnused(db(), tools.files)
    expect(stored(install)).toEqual({ found: [], uploads: [] })
    expect(await rows()).toEqual([])
    // Nothing to take away is no problem, and the session says there is none.
    expect((await owner.ask('DELETE', '/brand/logo')).status).toBe(204)
    expect((await openBrowser(install.app).ask('GET', '/session')).json.look.logo).toBeNull()
  })

  test('the same picture sent again is still the logo, and stays after the job runs', async () => {
    const install = await setUpInstall(db())
    const { owner, tools } = install
    const one = (await setLogo(install, owner, sample.png())).json.logo
    const two = (await setLogo(install, owner, sample.png())).json.logo
    expect(two).not.toBe(one)
    await removeUnused(db(), tools.files)
    expect(await logoOf(owner)).toBe(two)
    expect((await logoAt(install, idOf(two))).status).toBe(200)
  })

  test('is kept by the job even if its time had come, as long as it is the logo', async () => {
    const install = await setUpInstall(db())
    const { owner, tools } = install
    const id = idOf((await setLogo(install, owner, sample.png())).json.logo)
    await db()
      .updateTable('files')
      .set({ remove_at: new Date(Date.now() - 1000).toISOString() })
      .execute()
    await removeUnused(db(), tools.files)
    expect(stored(install).found).toEqual([id])
    expect((await rows()).map(each => each.id)).toEqual([id])
    expect((await logoAt(install, id)).status).toBe(200)
  })

  test('is only answered to when the ID is the one of the logo, with the same words as for any other', async () => {
    const install = await setUpInstall(db())
    const { owner } = install
    const docs = (
      await owner.ask('POST', '/types', {
        ...{ name: 'Doc', plural: 'Docs', icon: 'star', color: 'blue', private: false },
        fields: [
          { name: 'Name', kind: 'text', title: true },
          { name: 'Photos', kind: 'file', many: true },
        ],
      })
    ).json
    const photo = await upload(install, owner, 'p.png', sample.png())
    const entry = (await owner.ask('POST', '/entries', { type: docs.id, values: { name: 'A', photos: [photo.id] } }))
      .json
    const loose = await upload(install, owner, 'l.png', sample.png(5, 5))
    const old = idOf((await setLogo(install, owner, sample.png(1, 1))).json.logo)
    const current = idOf((await setLogo(install, owner, sample.png(2, 2))).json.logo)
    const same = async (id: string) => {
      const answer = await logoAt(install, id)
      return [
        answer.status,
        await answer.text(),
        answer.headers.get('content-type'),
        answer.headers.get('cache-control'),
      ]
    }
    const missing = await same('no-such-file')
    expect(missing[0]).toBe(404)
    for (const [what, id] of [
      ['a file of an entry', photo.id],
      ['a file nobody uses', loose.id],
      ['an old logo', old],
      ['the ID of an entry', entry.id],
      ['an ID that looks like the others', '0'.repeat(30)],
    ] as const)
      expect([what, await same(id)]).toEqual([what, missing])
    expect((await logoAt(install, current)).status).toBe(200)
  })

  test('is not a file that anyone can reach, change or delete through the files', async () => {
    const install = await setUpInstall(db())
    const { owner, add } = install
    const pia = await add('Pia', { ...manager, permissions: ['settings', 'purge'] })
    const vi = await add('Vi')
    const id = idOf((await setLogo(install, pia, sample.png())).json.logo)
    for (const who of [owner, pia, vi]) {
      for (const path of [`/files/${id}`, `/files/${id}/content`]) {
        const answer = await who.ask('GET', path)
        expect([path, answer.status, answer.codes]).toEqual([path, 404, ['not_found']])
      }
    }
    expect((await pia.ask('PATCH', `/files/${id}`, { name: 'mine.png' })).status).toBe(404)
    expect((await pia.ask('POST', `/files/${id}/delete-for-good`)).status).toBe(404)
    expect((await owner.ask('POST', `/files/${id}/delete-for-good`)).status).toBe(404)
    expect(await logoOf(owner)).toBe(`/api/v1/logo/${id}`)
    expect((await logoAt(install, id)).status).toBe(200)
    // A file that is the logo can not be put in an entry either.
    const type = (
      await owner.ask('POST', '/types', {
        ...{ name: 'Doc', plural: 'Docs', icon: 'star', color: 'blue', private: false },
        fields: [
          { name: 'Name', kind: 'text', title: true },
          { name: 'Photos', kind: 'file', many: true },
        ],
      })
    ).json
    const used = await owner.ask('POST', '/entries', { type: type.id, values: { name: 'A', photos: [id] } })
    expect(used.status).toBe(400)
  })

  test('can be set by someone who may change the settings, whatever they may do with types', async () => {
    const install = await setUpInstall(db())
    const { owner, add } = install
    const pia = await add('Pia', { role: 'viewer', usual: 'none', permissions: ['settings'], types: {} })
    const done = await setLogo(install, pia, sample.png())
    expect(done.status).toBe(200)
    expect(await logoOf(owner)).toBe(done.json.logo)
    expect((await pia.ask('DELETE', '/brand/logo')).status).toBe(204)
    expect(await logoOf(owner)).toBeNull()
  })

  test('can not be set or taken away by anyone without that permission', async () => {
    const install = await setUpInstall(db())
    const { owner, add } = install
    const plain = await add('Max', { ...startingAccess.admin, permissions: ['types', 'purge', 'people'] })
    const vi = await add('Vi')
    const stranger = openBrowser(install.app)
    const have = (await setLogo(install, owner, sample.png())).json.logo
    for (const who of [plain, vi]) {
      const answer = await setLogo(install, who, sample.png(9, 9))
      expect(answer.status).toBe(403)
      expect((await who.ask('DELETE', '/brand/logo')).status).toBe(403)
    }
    expect((await setLogo(install, stranger, sample.png())).status).toBe(401)
    expect((await stranger.ask('DELETE', '/brand/logo')).status).toBe(401)
    expect(await logoOf(owner)).toBe(have)
    // Nothing was kept of what was sent.
    expect(stored(install).found).toHaveLength(1)
    expect(stored(install).uploads).toEqual([])
  })

  test('is written down when it changes, and not when it is the same', async () => {
    const install = await setUpInstall(db())
    const { owner } = install
    const changes = async () =>
      (await db().selectFrom('activity').select('details').where('action', '=', 'settings_changed').execute()).map(
        each => (typeof each.details === 'string' ? JSON.parse(each.details) : each.details),
      )
    await owner.ask('DELETE', '/brand/logo')
    expect(await changes()).toEqual([])
    await setLogo(install, owner, sample.png())
    await owner.ask('DELETE', '/brand/logo')
    expect(await changes()).toEqual([{ changed: ['logo'] }, { changed: ['logo'] }])
    // Changing it does not use up anyone's marker, so someone who is changing the name is not in the way.
    expect((await owner.ask('GET', '/brand')).json.marker).toBe(1)
  })
})

test('a backup has the logo, and one whose logo is missing can still be restored', async () => {
  const folder = temporaryFolder()
  const opened = await openFolder(folder)
  const install = await setUpInstall(opened.db)
  const data = sample.png(4, 4)
  const id = idOf((await setLogo(install, install.owner, data)).json.logo)
  cpSync(places(folderOf(install.tools)).files, places(folder).files, { recursive: true })

  const backup = await makeBackup(folder)
  expect(readdirSync(places(backup).files, { recursive: true })).toContain(`${id.slice(-2)}/${id}`)
  const elsewhere = temporaryFolder()
  await restoreBackup(elsewhere, backup)
  const restored = await openFolder(elsewhere)
  expect(await restored.db.selectFrom('brands').select('logo').executeTakeFirstOrThrow()).toEqual({ logo: id })
  expect(existsSync(`${places(elsewhere).files}/${id.slice(-2)}/${id}`)).toBe(true)
  await restored.close()

  // Taken from the backup afterwards: restoring still works, and the logo is only missing.
  const damaged = temporaryFolder()
  const copy = `${damaged}/copy`
  cpSync(backup, copy, { recursive: true })
  cpSync(places(backup).files, places(copy).files, { recursive: true })
  rmSync(`${places(copy).files}/${id.slice(-2)}/${id}`)
  const target = temporaryFolder()
  await restoreBackup(target, copy)
  const reopened = await openFolder(target)
  await reopened.close()

  // Gone from the folder before the backup was made: the backup forgets it, instead of pointing nowhere.
  rmSync(`${places(folder).files}/${id.slice(-2)}/${id}`)
  const forgotten = await makeBackup(folder)
  const elsewhere2 = temporaryFolder()
  await restoreBackup(elsewhere2, forgotten)
  const after = await openFolder(elsewhere2)
  expect(await after.db.selectFrom('brands').select('logo').executeTakeFirstOrThrow()).toEqual({ logo: null })
  expect(await after.db.selectFrom('files').select('id').execute()).toEqual([])
  await after.close()
  await opened.close()
})
