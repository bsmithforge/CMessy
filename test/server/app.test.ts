import { mkdirSync, writeFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import type { Hono } from 'hono'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { z } from 'zod'
import { connect, type Database, update } from '../../src/server/data/database.ts'
import { isReachable } from '../../src/server/data/install.ts'
import { NodeSqliteDialect } from '../../src/server/data/sqlite.ts'
import { createApp } from '../../src/server/routes/app.ts'
import { check } from '../../src/server/routes/input.ts'
import type { Problem, Refused } from '../../src/shared/errors.ts'
import { toolsFor } from './browser.ts'
import { temporaryFolder } from './temporary.ts'

vi.mock(import('../../src/server/data/install.ts'), async original => {
  const real = await original()
  return { ...real, isReachable: vi.fn(real.isReachable) }
})
const log = vi.spyOn(console, 'log').mockImplementation(() => {})
let db: Database
let app: Hono

beforeEach(async () => {
  const web = temporaryFolder()
  mkdirSync(`${web}/assets`)
  writeFileSync(`${web}/index.html`, '<title>PocketOrganizer</title>')
  writeFileSync(`${web}/icon.svg`, '<svg/>')
  writeFileSync(`${web}/assets/main-abc.js`, 'let a')
  db = connect(new NodeSqliteDialect(new DatabaseSync(':memory:')))
  await update(db)
  app = createApp(toolsFor(db), web)
  return () => db.destroy()
})

describe('the API', () => {
  test('says whether the app and its database are working', async () => {
    const well = await app.request('/api/v1/health')
    expect([well.status, await well.json()]).toEqual([200, { status: 'ok' }])
    await db.destroy()
    const ill = await app.request('/api/v1/health')
    expect([ill.status, await ill.json()]).toMatchObject([503, { errors: [{ code: 'not_ready' }] }])
  })

  test('answers in the same form when an address does not exist', async () => {
    for (const path of ['/api/v2/health', '/api']) {
      const answer = await app.request(path)
      expect([path, answer.status, await answer.json()]).toMatchObject([path, 404, { errors: [{ code: 'not_found' }] }])
    }
  })

  test('refuses a request that is too large', async () => {
    const answer = await app.request('/api/v1/health', { method: 'POST', body: 'x'.repeat(1024 * 1024 + 1) })
    expect([answer.status, await answer.json()]).toMatchObject([413, { errors: [{ code: 'too_large' }] }])
  })

  test('keeps the details of an unexpected error in the log', async () => {
    vi.mocked(isReachable).mockRejectedValueOnce(new Error('private detail'))
    const answer = await app.request('/api/v1/health')
    const text = await answer.text()
    expect([answer.status, JSON.parse(text)]).toMatchObject([500, { errors: [{ code: 'unexpected' }] }])
    expect(text).not.toContain('private detail')
    expect(log).toHaveBeenCalledWith(expect.stringContaining('private detail'))
  })
})

describe('the interface', () => {
  test('every other address opens the interface, and is checked for updates each time', async () => {
    for (const path of ['/', '/songs/why-we-moved']) {
      const answer = await app.request(path)
      expect(await answer.text()).toContain('PocketOrganizer')
      expect(answer.headers.get('cache-control')).toBe('no-cache')
      expect(answer.headers.get('content-security-policy')).toContain("frame-ancestors 'none'")
    }
    expect(await (await app.request('/icon.svg')).text()).toBe('<svg/>')
  })

  test('built files are kept by the browser, and missing ones are missing', async () => {
    const file = await app.request('/assets/main-abc.js')
    expect(file.headers.get('cache-control')).toContain('immutable')
    expect((await app.request('/assets/old.js')).status).toBe(404)
    expect((await app.request('/../package.json')).headers.get('content-type')).toContain('html')
  })
})

describe('checking what arrives', () => {
  const shape = z.strictObject({
    title: z.string().min(1),
    fields: z.array(z.strictObject({ name: z.string(), size: z.number().optional() })),
  })
  const problems = (value: unknown): Problem[] => {
    try {
      check(shape, value)
      return []
    } catch (error) {
      return (error as Refused).problems
    }
  }

  test('accepts what fits', () => {
    expect(problems({ title: 'a', fields: [{ name: 'b' }] })).toEqual([])
  })

  test('reports every problem, and where it is', () => {
    expect(problems({ title: '', fields: [{ name: 'a', size: 'big' }, {}], titel: 1 })).toEqual([
      { code: 'required', field: 'title', message: 'title is required.' },
      { code: 'invalid_value', field: 'fields.0.size', message: expect.stringContaining('fields.0.size') },
      { code: 'required', field: 'fields.1.name', message: 'fields.1.name is required.' },
      { code: 'unknown_name', field: 'titel', message: 'There is no "titel" here.' },
    ])
    expect(problems(undefined)).toEqual([{ code: 'required', message: 'A value is required.' }])
    expect(() => check(z.strictObject({ code: z.string().min(8) }), { code: 'abc' })).toThrow(
      'code must have at least 8 characters.',
    )
  })
})
