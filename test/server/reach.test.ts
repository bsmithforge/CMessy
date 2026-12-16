// Who can reach what. Tries every address the API has.

import { expect, test } from 'vitest'
import { createApp } from '../../src/server/routes/app.ts'
import { network } from '../../src/server/routes/visitor.ts'
import { startingAccess } from '../../src/shared/access.ts'
import { openBrowser, password, setUpInstall, toolsFor } from './browser.ts'
import { onBothEngines } from './engines.ts'

const access = startingAccess.viewer

/**
 * Every address, with a request that would otherwise work, and what someone with too little access
 * gets. "open" is for everyone, and "own" is for anyone who is signed in, about themselves.
 */
const addresses: Record<string, ['open' | 'own' | 'people', body?: object]> = {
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
}

onBothEngines('every address', db => {
  test('refuses anyone who may not use it, and does nothing for them', async () => {
    const { app, owner, add } = await setUpInstall(db())
    const found = app.routes
      .filter(({ method, path }) => method !== 'ALL' && path.startsWith('/api/v1/'))
      .map(({ method, path }) => `${method} ${path.replace('/api/v1', '')}`)
    expect([...new Set(found)].sort(), 'add new addresses to the list in this test').toEqual(
      Object.keys(addresses).sort(),
    )

    // Has every permission except the one these need.
    const jo = await add('Jo', { role: 'admin', usual: 'edit', permissions: ['types', 'purge', 'settings'] })
    const al = await add('Al')
    const invitation = (await owner.ask('POST', '/invitations', { email: 'a@example.com', access })).json
    await owner.ask('POST', `/members/${al.id}/password-link`)
    const everything = async () => [
      (await owner.ask('GET', '/members')).json,
      (await owner.ask('GET', '/invitations')).json,
    ]
    const before = await everything()

    for (const [address, [needs, body]] of Object.entries(addresses)) {
      if (needs === 'open') continue
      const [method, pattern] = address.split(' ') as [string, string]
      const path = pattern.replace(':id', pattern.startsWith('/members') ? al.id : invitation.id)
      const stranger = await openBrowser(app).ask(method, path, body)
      expect([address, stranger.status, stranger.codes]).toEqual([address, 401, ['not_signed_in']])
      const { status, codes } = await jo.ask(method, path, body)
      expect([address, status, codes]).toEqual([address, ...(needs === 'own' ? [204, []] : [403, ['not_allowed']])])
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
