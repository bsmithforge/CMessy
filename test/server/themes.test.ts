// Themes: folders in the data folder that are read each time, so that adding one takes no restart.

import { mkdirSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { folderThemes } from '../../src/server/data/themes.ts'
import { folderOf, openBrowser, setUpInstall } from './browser.ts'
import { onBothEngines } from './engines.ts'
import { temporaryFolder } from './temporary.ts'

const theme = { name: 'Shell', look: 'dark', stylesheet: 'theme.css', sounds: { open: 'sounds/open.mp3' } }

async function setUp(db: ReturnType<Parameters<Parameters<typeof onBothEngines>[1]>[0]>) {
  const install = await setUpInstall(db)
  const themes = join(folderOf(install.tools), 'themes')
  mkdirSync(themes, { recursive: true })
  /** Adds or replaces files of a theme. A string is written as it is, anything else as JSON. */
  const put = (key: string, files: Record<string, unknown>) => {
    for (const [path, content] of Object.entries(files)) {
      mkdirSync(join(themes, key, path, '..'), { recursive: true })
      writeFileSync(join(themes, key, path), typeof content === 'string' ? content : JSON.stringify(content))
    }
  }
  const get = (path: string, headers: Record<string, string> = {}) =>
    install.app.request(`/themes/${path}`, { headers })
  const signedOut = () => openBrowser(install.app)
  return { ...install, themes, put, get, signedOut }
}

onBothEngines('themes', db => {
  test('are listed for everyone, with the usual values filled in, without a restart', async () => {
    const world = await setUp(db())
    const { owner, signedOut, put } = world
    expect((await owner.ask('GET', '/session')).json.themes).toEqual([])

    put('shell', { 'theme.json': theme, 'theme.css': 'a{}', 'sounds/open.mp3': 'x' })
    put('plain', { 'theme.json': { name: 'Plain' }, 'theme.css': 'a{}' })
    const expected = [
      { key: 'plain', name: 'Plain', look: 'both', stylesheet: '/themes/plain/theme.css', sounds: {} },
      {
        ...{ key: 'shell', name: 'Shell', look: 'dark', stylesheet: '/themes/shell/theme.css' },
        sounds: { open: '/themes/shell/sounds/open.mp3' },
      },
    ]
    expect((await owner.ask('GET', '/session')).json.themes).toEqual(expected)
    const out = await signedOut().ask('GET', '/session')
    expect(out.json).toMatchObject({ state: 'signed_out', themes: expected })
  })

  test('leave alone what they do not know, and drop sounds for moments that do not exist', async () => {
    const { owner, put } = await setUp(db())
    put('newer', {
      'theme.json': { ...theme, from: 'later', sounds: { open: 'a.mp3' } },
      'theme.css': 'a{}',
      'a.mp3': 'x',
    })
    const [found] = (await owner.ask('GET', '/session')).json.themes
    expect(found).toEqual({
      ...{ key: 'newer', name: 'Shell', look: 'dark', stylesheet: '/themes/newer/theme.css' },
      sounds: { open: '/themes/newer/a.mp3' },
    })
  })

  test('lose a sound that cannot play, say so, and are still listed', async () => {
    const { owner, tools, put } = await setUp(db())
    const sounds = { open: 'open.mp3', close: 'missing.mp3', bang: 'bang.mp3', move: 'dir' }
    put('half', {
      'theme.json': { name: 'Half', sounds },
      'theme.css': 'a{}',
      'open.mp3': 'x',
      'bang.mp3': 'x',
      'dir/x': 'x',
    })
    const [found] = (await owner.ask('GET', '/session')).json.themes
    expect(found.sounds).toEqual({ open: '/themes/half/open.mp3' })
    const problems = await tools.themes.problems()
    expect(problems).toHaveLength(3)
    for (const word of ['"missing.mp3"', '"bang"', '"dir"']) expect(problems.join('\n')).toContain(word)
  })

  test('that are broken are left out, and say why, while the others still work', async () => {
    const { owner, tools, put } = await setUp(db())
    put('good', { 'theme.json': { name: 'Good' }, 'theme.css': 'a{}' })
    put('no-style', { 'theme.json': { name: 'X' } })
    put('nothing', { 'theme.css': 'a{}' })
    put('garbled', { 'theme.json': '{ not json' })
    put('nameless', { 'theme.json': { look: 'dark' } })
    put('wrong-look', { 'theme.json': { name: 'X', look: 'purple' } })
    put('outside', { 'theme.json': { name: 'X', stylesheet: '/etc/passwd' } })
    put('.hidden', { 'theme.json': { name: 'Hidden' } })
    writeFileSync(join(folderOf(tools), 'themes', 'file.txt'), 'not a folder')

    expect((await owner.ask('GET', '/session')).json.themes.map((each: { key: string }) => each.key)).toEqual(['good'])
    const problems = await tools.themes.problems()
    expect(problems).toHaveLength(6)
    for (const key of ['nothing', 'garbled', 'nameless', 'wrong-look', 'outside', 'no-style'])
      expect(problems.join('\n')).toContain(`"${key}"`)
    expect(problems.find(each => each.includes('"nameless"'))).toContain('"name"')
    expect(problems.find(each => each.includes('"wrong-look"'))).toContain('"look"')
  })

  test('a missing folder, or an empty one, gives no themes', async () => {
    const { tools } = await setUp(db())
    expect(await tools.themes.list()).toEqual([])
    const missing = folderThemes(join(temporaryFolder(), 'nowhere'))
    expect([await missing.list(), await missing.problems(), await missing.open('a', 'b.css')]).toEqual([
      [],
      [],
      undefined,
    ])
  })

  test('hand out their files to anyone, in a way that browsers can check cheaply', async () => {
    const { put, get } = await setUp(db())
    put('shell', {
      'theme.json': theme,
      'theme.css': 'a{}',
      'sounds/open.mp3': 'x',
      'fonts/f.woff2': 'f',
      'p.PNG': 'p',
    })
    const css = await get('shell/theme.css')
    expect(css.status).toBe(200)
    expect(css.headers.get('content-type')).toBe('text/css; charset=utf-8')
    expect(css.headers.get('cache-control')).toBe('no-cache')
    expect(css.headers.get('content-security-policy')).toContain("default-src 'none'")
    expect(css.headers.get('content-security-policy')).toContain("frame-ancestors 'none'")
    expect(await css.text()).toBe('a{}')
    expect((await get('shell/sounds/open.mp3')).headers.get('content-type')).toBe('audio/mpeg')
    expect((await get('shell/fonts/f.woff2')).headers.get('content-type')).toBe('font/woff2')
    expect((await get('shell/p.PNG')).headers.get('content-type')).toBe('image/png')

    const etag = css.headers.get('etag')!
    const same = await get('shell/theme.css', { 'if-none-match': etag })
    expect(same.status).toBe(304)
    expect(await same.text()).toBe('')
    put('shell', { 'theme.css': 'a{color:red}' })
    const changed = await get('shell/theme.css', { 'if-none-match': etag })
    expect(changed.status).toBe(200)
    expect(await changed.text()).toBe('a{color:red}')
  })

  test('give "not found" for anything else', async () => {
    const world = await setUp(db())
    const { put, get, themes } = world
    put('shell', { 'theme.json': theme, 'theme.css': 'a{}', 'script.js': 'x', 'page.html': 'x', '.secret.css': 'x' })
    put('.dotted', { 'theme.css': 'x' })
    put('shell', { 'sub/.git/config.css': 'x' })
    writeFileSync(join(themes, 'outside.css'), 'outside')
    const outside = temporaryFolder()
    writeFileSync(join(outside, 'leak.css'), 'leak')
    symlinkSync(join(outside, 'leak.css'), join(themes, 'shell', 'leak.css'))
    symlinkSync(outside, join(themes, 'shell', 'away'))
    symlinkSync(themes, join(themes, 'shell', 'up'))

    const paths = [
      ...['shell/theme.json', 'shell/script.js', 'shell/page.html', 'shell/missing.css', 'shell/sub/missing/x.css'],
      ...['shell/.secret.css', '.dotted/theme.css', 'shell/sub/.git/config.css'],
      ...['shell/..%2Foutside.css', 'shell/%2e%2e%2foutside.css', 'shell/..%5Coutside.css', 'shell%2F..%2Foutside.css'],
      ...['shell/a%5Cb.css', 'shell/leak.css', 'shell/away/leak.css', 'shell/up/outside.css', 'nobody/theme.css'],
      'shell/theme.css%00.css',
    ]
    for (const path of paths) {
      const answer = await get(path)
      expect(answer.status, path).toBe(404)
      expect(await answer.text(), path).not.toMatch(/outside|leak/)
    }
    expect((await get('shell/theme.css')).status).toBe(200)
  })

  test('can be a link to a folder somewhere else, on purpose', async () => {
    const { owner, get, themes } = await setUp(db())
    const elsewhere = temporaryFolder()
    writeFileSync(join(elsewhere, 'theme.json'), JSON.stringify({ name: 'Away' }))
    writeFileSync(join(elsewhere, 'theme.css'), 'away{}')
    symlinkSync(elsewhere, join(themes, 'away'))
    expect((await owner.ask('GET', '/session')).json.themes).toMatchObject([{ key: 'away', name: 'Away' }])
    expect(await (await get('away/theme.css')).text()).toBe('away{}')
  })
})
