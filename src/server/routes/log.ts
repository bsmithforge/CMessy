// Addresses for the log of an entry.

import { Hono } from 'hono'
import { z } from 'zod'
import { mostInLog } from '../../shared/log.ts'
import { addToLog, correctItem, deleteItemForGood, logOf, removeItem } from '../actions/log.ts'
import type { Tools } from '../tools.ts'
import { readBody, readQuery } from './input.ts'
import type { SignedIn } from './people.ts'
import { limit } from './shapes.ts'

const logQuery = z.strictObject({
  /** The key or the ID of one field. */
  field: z.string().optional(),
  /** Only the notes. */
  notes: z.stringbool().default(false),
  after: z.string().max(200).default(''),
  limit,
})
const said = {
  at: z.string().max(40).optional(),
  value: z.unknown().optional(),
  text: z.string().max(mostInLog.text, 'can have up to 10,000 characters').optional(),
  links: z.array(z.string()).optional(),
}
const addShape = z.strictObject({ field: z.string().optional(), ...said, once: z.uuid().optional() })
const correctShape = z.strictObject({ marker: z.number().int(), ...said })

export function logRoutes(tools: Tools) {
  return new Hono<SignedIn>()
    .get('/entries/:id/log', async c =>
      c.json(await logOf(tools, c.get('person'), c.req.param('id'), readQuery(c, logQuery))),
    )
    .post('/entries/:id/log', async c =>
      c.json(await addToLog(tools, c.get('person'), c.req.param('id'), await readBody(c, addShape)), 201),
    )
    .patch('/entries/:id/log/:item', async c => {
      const { id, item } = c.req.param()
      return c.json(await correctItem(tools, c.get('person'), id, item, await readBody(c, correctShape)))
    })
    .delete('/entries/:id/log/:item', async c => {
      const { id, item } = c.req.param()
      return c.json(await removeItem(tools, c.get('person'), id, item, true))
    })
    .post('/entries/:id/log/:item/restore', async c => {
      const { id, item } = c.req.param()
      return c.json(await removeItem(tools, c.get('person'), id, item, false))
    })
    .post('/entries/:id/log/:item/delete-for-good', async c => {
      const { id, item } = c.req.param()
      await deleteItemForGood(tools, c.get('person'), id, item)
      return c.body(null, 204)
    })
}
