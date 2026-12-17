// The reference for other programs. It is made from the code, so these only see that nothing is missing.

import { expect, test } from 'vitest'
import { createApp } from '../../src/server/routes/app.ts'
import { addressesOf, describeApi } from '../../src/server/routes/reference.ts'
import type { Tools } from '../../src/server/tools.ts'
import { apiPage } from './api-page.ts'

const app = createApp({ address: '' } as Tools, '.')

test('every address says what it does', () => {
  const all = app.routes
    .filter(({ method, path }) => method !== 'ALL' && path.startsWith('/api/v1/'))
    .map(({ method, path }) => `${method} ${path.replace('/api/v1', '')}`)
  const said = addressesOf(app).map(({ method, path }) => `${method} ${path}`)
  expect(new Set(said), 'put about() beside the address').toEqual(new Set(all))
  expect(new Set(said).size, 'each once').toBe(said.length)
})

test('gives it to other programs, also before signing in', async () => {
  const answer = await app.request('/api/v1/openapi.json')
  const description = (await answer.json()) as ReturnType<typeof describeApi>
  expect(answer.status).toBe(200)
  expect(Object.keys(description.paths)).toContain('/entries/{id}')
  // Every shape that is referred to has to be there.
  const names = [...JSON.stringify(description).matchAll(/"#\/components\/schemas\/(\w+)"/g)].map(([, name]) => name)
  expect(names.filter(name => !(name! in description.components.schemas))).toEqual([])
})

test('docs/api.md is up to date', async () => {
  // To write it again: npm run api
  await expect(apiPage(describeApi(app))).toMatchFileSnapshot('../../docs/api.md')
})
