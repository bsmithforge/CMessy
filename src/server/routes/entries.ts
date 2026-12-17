// Addresses for entries.

import { Hono } from 'hono'
import { z } from 'zod'
import { kinds, most } from '../../shared/types.ts'
import { emptyShape, mostOf } from '../../shared/views.ts'
import { editEntry, linkedFrom, makeEntry, oneEntry } from '../actions/entries.ts'
import { entriesOf, extraParts, searchEntries, valuesOf } from '../actions/find.ts'
import { historyOf, oneVersion, restoreVersion } from '../actions/history.ts'
import { deleteForGood, restore, trash } from '../actions/trash.ts'
import type { Tools } from '../tools.ts'
import { readBody, readQuery } from './input.ts'
import type { SignedIn } from './people.ts'
import { limit, list, listQuery, name, shape } from './shapes.ts'

const key = z.string().trim().max(60).optional()
const extra = z.strictObject({
  // The interface chooses the ID of a new one, so that it can go on changing it at once.
  id: z.uuid().optional(),
  name: name.optional(),
  kind: z.enum(kinds).optional(),
  unit: z.string().trim().max(most.unit).optional(),
  running: z.boolean().optional(),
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
const changeShape = z.strictObject({
  marker: z.string(),
  key,
  values,
  extra: z.array(extra).default([]),
  /** What someone gave up for what somebody else wrote. It only goes into the history. */
  asides: z
    .array(z.strictObject({ id: z.uuid(), values, extra: z.array(extra).default([]) }))
    .max(100)
    .optional(),
})

/** Says where a page of a shaped list goes on, so it has to hold a value for everything it is sorted by. */
const after = z.string().max(4000).default('')
const text = z.string().trim().max(mostOf.words).default('')
const entriesQuery = z.strictObject({
  type: z.string(),
  trashed: z.stringbool().default(false),
  text,
  /** As JSON, because it has lists in it. */
  shape: z
    .string()
    .max(mostOf.shape * 2)
    .transform((text, context) => {
      try {
        return JSON.parse(text)
      } catch {
        context.addIssue({ code: 'custom', message: 'must be JSON' })
        return z.NEVER
      }
    })
    .pipe(shape)
    .default(emptyShape),
  after,
  limit,
})
const searchQuery = z.strictObject({
  text,
  /** The IDs of types, with commas between them. All of them if it is left out. */
  types: z
    .string()
    .transform(each => each.split(','))
    .optional(),
  /** Only looks at what entries are called. */
  title: z.stringbool().default(false),
  after,
  limit,
})

export function entryRoutes(tools: Tools) {
  return new Hono<SignedIn>()
    .get('/search', async c => {
      const { types, ...query } = readQuery(c, searchQuery)
      return c.json(await searchEntries(tools, c.get('person'), { ...query, types }))
    })
    .get('/entries', async c => c.json(await entriesOf(tools, c.get('person'), readQuery(c, entriesQuery))))
    .get('/types/:id/extra-fields', async c =>
      c.json({ items: await extraParts(tools, c.get('person'), c.req.param('id')), next: null }),
    )
    .get('/types/:id/values', async c => {
      const query = readQuery(c, z.strictObject({ field: z.string(), text }))
      return c.json({ items: await valuesOf(tools, c.get('person'), c.req.param('id'), query), next: null })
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
    .get('/entries/:id/history', async c => c.json(await historyOf(tools, c.get('person'), c.req.param('id'))))
    .get('/entries/:id/history/:version', async c =>
      c.json(await oneVersion(tools, c.get('person'), c.req.param('id'), c.req.param('version'))),
    )
    .post('/entries/:id/history/:version/restore', async c => {
      const { id, version } = c.req.param()
      const { marker } = await readBody(c, z.strictObject({ marker: z.string() }))
      return c.json(await restoreVersion(tools, c.get('person'), id, version, marker))
    })
    .get('/entries/:id/linked-from', async c => {
      const read = (after: string, limit: number) =>
        linkedFrom(tools, c.get('person'), c.req.param('id'), { after, limit })
      return c.json(await list(readQuery(c, listQuery), read))
    })
}
