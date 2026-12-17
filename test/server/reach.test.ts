// Who can reach what. Tries every address the API has.

import { expect, test } from 'vitest'
import { createApp } from '../../src/server/routes/app.ts'
import { network } from '../../src/server/routes/visitor.ts'
import { startingAccess } from '../../src/shared/access.ts'
import { openBrowser, password, setUpInstall, toolsFor } from './browser.ts'
import { onBothEngines } from './engines.ts'
import { upload } from './file-tools.ts'

const access = startingAccess.viewer
const type = { name: 'Thing', plural: 'Things', icon: 'star', color: 'blue', private: false }
const fields = [
  { name: 'Name', kind: 'text', title: true },
  { name: 'Size', kind: 'text', hidden: true },
  { name: 'Photos', kind: 'file', many: true },
]

/**
 * Every address, with a request that would otherwise work, and what someone with too little access
 * gets. "open" is for everyone, and "own" is for anyone who is signed in, about themselves. "edit" is
 * for those who may change entries of that type, and "purge" for those who may also delete them for good.
 * "mine" is something that only exists for whoever made it.
 */
const addresses: Record<string, ['open' | 'own' | 'people' | 'types' | 'edit' | 'purge' | 'mine', body?: object]> = {
  'GET /health': ['open'],
  'GET /session': ['open'],
  'POST /session': ['open', { email: 'sam@example.com', password }],
  'DELETE /session': ['open'],
  'POST /setup': ['open', { code: 'x', place: 'x', name: 'x', email: 'x@example.com', password, timeZone: 'UTC' }],
  'POST /links/check': ['open', { token: 'x' }],
  'POST /links/join': ['open', { token: 'x', password }],
  'POST /links/new-password': ['open', { token: 'x', password }],
  'PATCH /account': ['own', {}],
  'GET /members': ['people'],
  'GET /members/:id': ['people'],
  'PATCH /members/:id': ['people', { access, marker: 1 }],
  'DELETE /members/:id': ['people'],
  'POST /members/:id/password-link': ['people'],
  'DELETE /members/:id/password-link': ['people'],
  'GET /invitations': ['people'],
  'POST /invitations': ['people', { email: 'new@example.com', access }],
  'DELETE /invitations/:id': ['people'],
  'POST /invitations/:id/replace': ['people'],
  // Shows only the types that someone can see. The tests for types look at that closely.
  'GET /types': ['own'],
  'GET /types/:id': ['own'],
  'POST /types': ['types', { ...type, plural: 'Others', fields }],
  'PATCH /types/:id': ['types', { name: 'Other', marker: 1 }],
  'DELETE /types/:id': ['types'],
  'POST /types/:id/fields/:field/convert': ['types', { kind: 'number', marker: 1, apply: true }],
  'DELETE /types/:id/fields/:field?marker=1': ['types'],
  'POST /types/:id/extra-fields/adopt': ['types', { ref: 'extra:text:nickname', marker: 1 }],
  // These show only what someone can see too. The tests for entries look at that closely.
  'GET /entries?type=:type': ['own'],
  'GET /entries/:id': ['own'],
  'GET /entries/:id/linked-from': ['own'],
  'GET /search': ['own'],
  'GET /types/:id/extra-fields': ['own'],
  'GET /types/:id/values?field=entry:added_by': ['own'],
  'GET /views': ['own'],
  'POST /views': ['edit', { type: ':type', name: 'Ours', shared: true }],
  'PATCH /views/:id': ['mine', { marker: 1, name: 'Other' }],
  'DELETE /views/:id': ['mine'],
  'POST /entries': ['edit', { type: ':type', values: { name: 'Other' } }],
  'PATCH /entries/:id': ['edit', { marker: '1-1', values: { name: 'Other' } }],
  'DELETE /entries/:id': ['edit'],
  'POST /entries/:id/restore': ['edit'],
  'POST /entries/:id/delete-for-good': ['purge'],
  'GET /entries/:id/history': ['own'],
  'GET /entries/:id/history/:version': ['own'],
  'POST /entries/:id/history/:version/restore': ['edit', { marker: '1-1' }],
  'GET /entries/:id/log': ['own'],
  'POST /entries/:id/log': ['edit', { text: 'Other' }],
  'PATCH /entries/:id/log/:item': ['edit', { marker: 1, text: 'Other' }],
  'DELETE /entries/:id/log/:item': ['edit'],
  'POST /entries/:id/log/:item/restore': ['edit'],
  'POST /entries/:id/log/:item/delete-for-good': ['purge'],
  // Anyone who can change at least one type may add one. What each can open is for the tests of files.
  'POST /files?name=a.txt': ['edit'],
  'GET /files/:id': ['own'],
  'GET /files/:id/content': ['own'],
  'PATCH /files/:id': ['edit', { name: 'Other' }],
  'POST /files/:id/delete-for-good': ['purge'],
}

onBothEngines('every address', db => {
  test('refuses anyone who may not use it, and does nothing for them', async () => {
    const { app, owner, add } = await setUpInstall(db())
    const found = app.routes
      .filter(({ method, path }) => method !== 'ALL' && path.startsWith('/api/v1/'))
      .map(({ method, path }) => `${method} ${path.replace('/api/v1', '')}`)
    expect([...new Set(found)].sort(), 'add new addresses to the list in this test').toEqual(
      Object.keys(addresses)
        .map(each => each.split('?')[0])
        .sort(),
    )

    // Each has every permission except the one that some of these need.
    const all = { role: 'admin', usual: 'edit', types: {} }
    const without = {
      people: await add('Jo', { ...all, permissions: ['types', 'purge', 'settings'] }),
      types: await add('Kim', { ...all, permissions: ['purge', 'people', 'settings'] }),
      purge: await add('Max', { ...all, permissions: ['types', 'people', 'settings'] }),
      edit: await add('Pat', { ...all, usual: 'view', permissions: ['types', 'purge', 'people', 'settings'] }),
    }
    const thing = (await owner.ask('POST', '/types', { ...type, fields })).json
    const entry = (await owner.ask('POST', '/entries', { type: thing.id, values: { name: 'One' } })).json
    const item = (await owner.ask('POST', `/entries/${entry.id}/log`, { text: 'One' })).json
    // Something that the helpers of these tests can read as a reply, when it is sent.
    const file = await upload({ app }, owner, 'one.json', '{}')
    await owner.ask('PATCH', `/entries/${entry.id}`, { marker: entry.marker, values: { photos: [file.id] } })
    const { items: versions } = (await owner.ask('GET', `/entries/${entry.id}/history`)).json
    const view = (await owner.ask('POST', '/views', { type: thing.id, name: 'Mine' })).json
    const al = await add('Al')
    const invitation = (await owner.ask('POST', '/invitations', { email: 'a@example.com', access })).json
    await owner.ask('POST', `/members/${al.id}/password-link`)
    const everything = async () => [
      (await owner.ask('GET', '/members')).json,
      (await owner.ask('GET', '/invitations')).json,
      (await owner.ask('GET', '/types')).json,
      (await owner.ask('GET', `/entries/${entry.id}`)).json,
      (await owner.ask('GET', `/entries/${entry.id}/log`)).json,
      (await owner.ask('GET', `/entries/${entry.id}/history`)).json,
      (await owner.ask('GET', '/views')).json,
      (await owner.ask('GET', `/files/${file.id}`)).json,
    ]
    const before = await everything()

    for (const [address, [needs, body]] of Object.entries(addresses)) {
      if (needs === 'open') continue
      const [method, pattern] = address.split(' ') as [string, string]
      const ids = {
        members: al.id,
        invitations: invitation.id,
        types: thing.id,
        entries: entry.id,
        files: file.id,
        views: view.id,
      } as Record<string, string>
      const path = pattern
        .replace(':id', ids[pattern.split('/')[1]!]!)
        .replace(':field', thing.fields[1].id)
        .replace(':item', item.id)
        .replace(':version', versions[0].id)
        .replace(':type', thing.id)
      const sent = body && JSON.parse(JSON.stringify(body).replace(':type', thing.id))
      const stranger = await openBrowser(app).ask(method, path, sent)
      expect([address, stranger.status, stranger.codes]).toEqual([address, 401, ['not_signed_in']])
      const { status, codes } = await without[needs === 'own' || needs === 'mine' ? 'people' : needs].ask(
        method,
        path,
        sent,
      )
      const refused = needs === 'mine' ? [404, ['not_found']] : [403, ['not_allowed']]
      expect([address, status, codes]).toEqual([
        address,
        ...(needs === 'own' ? [method === 'GET' ? 200 : 204, []] : refused),
      ])
    }
    expect(await everything()).toEqual(before)
    expect((await openBrowser(app).ask('GET', '/nothing')).status).toBe(401)
    expect((await owner.ask('GET', '/nothing')).status).toBe(404)
  })

  test('refuses changes that another website asks for', async () => {
    const { app, tools } = await setUpInstall(db())
    const body = { email: 'sam@example.com', password }
    const elsewhere = createApp({ ...tools, address: 'https://things.example' }, '.')
    for (const [headers, allowed] of [
      [{}, true],
      [{ 'sec-fetch-site': 'same-origin' }, true],
      [{ 'sec-fetch-site': 'none' }, true],
      [{ 'sec-fetch-site': 'same-site' }, false],
      [{ 'sec-fetch-site': 'cross-site' }, false],
      // Browsers leave that header out on plain HTTP, but send this one.
      [{ origin: 'http://192.168.1.5:3000', host: '192.168.1.5:3000' }, true],
      [{ origin: 'http://evil.example', host: '192.168.1.5:3000' }, false],
      [{ origin: 'null', host: '192.168.1.5:3000' }, false],
      [{ origin: 'https://things.example', host: 'inside:3000' }, true],
    ] as [Record<string, string>, boolean][]) {
      const app_ = headers.origin === 'https://things.example' ? elsewhere : app
      const { status, codes } = await openBrowser(app_).ask('POST', '/session', body, headers)
      expect([headers, status, codes]).toEqual([headers, ...(allowed ? [204, []] : [403, ['not_same_site']])])
    }
  })

  test('cookies are kept from scripts and other sites, and answers are never stored', async () => {
    const { owner, tools } = await setUpInstall(db())
    const body = { email: 'sam@example.com', password }
    const plain = await owner.ask('POST', '/session', body)
    expect(plain.headers.getSetCookie()).toEqual([expect.stringMatching(/HttpOnly; SameSite=Lax/i)])
    expect(plain.headers.getSetCookie()[0]).not.toMatch(/; Secure/i)
    expect(plain.headers.get('cache-control')).toBe('no-store')
    const overHttps = createApp(toolsFor(tools.db, 'https://things.example'), '.')
    const cookie = (await openBrowser(overHttps).ask('POST', '/session', body)).headers.getSetCookie()[0]
    expect(cookie).toMatch(/^__Secure-.*; Secure/i)
  })

  test('behind a proxy, each visitor has their own limit', async () => {
    const guess = { email: 'sam@example.com', password: 'wrong' }
    const { app } = await setUpInstall(db(), 1)
    const proxy = openBrowser(app, '172.17.0.1')
    const from = (address: string) => ({ 'x-forwarded-for': `1.1.1.1, ${address}` })
    for (let i = 0; i < 10; i++) await proxy.ask('POST', '/session', guess, from('8.8.8.8'))
    expect((await proxy.ask('POST', '/session', guess, from('8.8.8.8'))).status).toBe(429)
    expect((await proxy.ask('POST', '/session', guess, from('9.9.9.9'))).status).toBe(401)
  })

  test('without one, nobody can pretend to be someone else', async () => {
    const guess = { email: 'sam@example.com', password: 'wrong' }
    const { app } = await setUpInstall(db())
    const { ask } = openBrowser(app)
    for (let i = 0; i < 10; i++) await ask('POST', '/session', guess, { 'x-forwarded-for': `8.8.8.${i}` })
    expect((await ask('POST', '/session', guess, { 'x-forwarded-for': '8.8.8.99' })).status).toBe(429)
  })
})

test('addresses of one home count as one visitor', () => {
  expect(network('::ffff:10.0.0.1')).toBe('10.0.0.1')
  expect(network('2001:db8:1:2:3:4:5:6')).toBe('2001:db8:1:2::/64')
  expect(network('2001:0db8:0001:0002::9')).toBe('2001:db8:1:2::/64')
  expect(network('fe80::1%en0')).toBe('fe80:0:0:0::/64')
  expect(network('::1')).toBe('0:0:0:0::/64')
  expect(network('unknown')).toBe('unknown')
})
