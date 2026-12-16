// Addresses for saved views.

import { Hono } from 'hono'
import { z } from 'zod'
import { editView, makeView, removeView, viewsOf } from '../actions/views.ts'
import type { Tools } from '../tools.ts'
import { readBody, readQuery } from './input.ts'
import type { SignedIn } from './people.ts'
import { name, shape } from './shapes.ts'

const newShape = z.strictObject({
  type: z.string(),
  name,
  shared: z.boolean().default(false),
  shape: shape.prefault({}),
})
const changeShape = z.strictObject({
  marker: z.number().int(),
  name: name.optional(),
  shared: z.boolean().optional(),
  shape: shape.optional(),
})

export function viewRoutes(tools: Tools) {
  return new Hono<SignedIn>()
    .get('/views', async c => {
      const { type } = readQuery(c, z.strictObject({ type: z.string().optional() }))
      return c.json({ items: await viewsOf(tools, c.get('person'), type), next: null })
    })
    .post('/views', async c => c.json(await makeView(tools, c.get('person'), await readBody(c, newShape)), 201))
    .patch('/views/:id', async c =>
      c.json(await editView(tools, c.get('person'), c.req.param('id'), await readBody(c, changeShape))),
    )
    .delete('/views/:id', async c => {
      await removeView(tools, c.get('person'), c.req.param('id'))
      return c.body(null, 204)
    })
}
