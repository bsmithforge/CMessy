// Addresses for entries.

import { Hono } from 'hono'
import { z } from 'zod'
import { kinds, most } from '../../shared/types.ts'
import { editEntry, entriesOf, linkedFrom, makeEntry, oneEntry, searchEntries } from '../actions/entries.ts'
import { deleteForGood, restore, trash } from '../actions/trash.ts'
import type { Tools } from '../tools.ts'
import { readBody, readQuery } from './input.ts'
import type { SignedIn } from './people.ts'
import { list, listQuery, name } from './shapes.ts'

const key = z.string().trim().max(60).optional()
const extra = z.strictObject({
  // The interface chooses the ID of a new one, so that it can go on changing it at once.
  id: z.uuid().optional(),
  name: name.optional(),
  kind: z.enum(kinds).optional(),
  unit: z.string().trim().max(most.unit).optional(),
  value: z.unknown().optional(),
  remove: z.boolean().optional(),
})
const values = z.record(z.string(), z.unknown()).default({})
const newShape = z.strictObject({
  type: z.string(),
  key,
  values,
  extra: z.array(extra).default([]),
  once: z.uuid().optional(),
})
const changeShape = z.strictObject({ marker: z.string(), key, values, extra: z.array(extra).default([]) })

const entriesQuery = listQuery.extend({
  type: z.string(),
  trashed: z.stringbool().default(false),
})
const searchQuery = z.strictObject({
  text: z.string().trim().max(200).default(''),
  /** The IDs of types, with commas between them. All of them if it is left out. */
  types: z
    .string()
    .transform(each => each.split(','))
    .optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
})

export function entryRoutes(tools: Tools) {
  return new Hono<SignedIn>()
    .get('/search', async c => {
      const { types, ...query } = readQuery(c, searchQuery)
      return c.json({ items: await searchEntries(tools, c.get('person'), { ...query, types }), next: null })
    })
    .get('/entries', async c => {
      const { type, trashed, ...page } = readQuery(c, entriesQuery)
      const read = (after: string, limit: number) => entriesOf(tools, c.get('person'), { type, trashed, after, limit })
      return c.json(await list(page, read))
    })
    .post('/entries', async c => c.json(await makeEntry(tools, c.get('person'), await readBody(c, newShape)), 201))
    .get('/entries/:id', async c => c.json(await oneEntry(tools, c.get('person'), c.req.param('id'))))
    .patch('/entries/:id', async c =>
      c.json(await editEntry(tools, c.get('person'), c.req.param('id'), await readBody(c, changeShape))),
    )
    .delete('/entries/:id', async c => {
      await trash(tools, c.get('person'), c.req.param('id'))
      return c.body(null, 204)
    })
    .post('/entries/:id/restore', async c => {
      await restore(tools, c.get('person'), c.req.param('id'))
      return c.body(null, 204)
    })
    .post('/entries/:id/delete-for-good', async c => {
      await deleteForGood(tools, c.get('person'), c.req.param('id'))
      return c.body(null, 204)
    })
    .get('/entries/:id/linked-from', async c => {
      const read = (after: string, limit: number) =>
        linkedFrom(tools, c.get('person'), c.req.param('id'), { after, limit })
      return c.json(await list(readQuery(c, listQuery), read))
    })
}
