// Addresses for types and their fields.

import { Hono } from 'hono'
import { z } from 'zod'
import { colors, isIcon } from '../../shared/looks.ts'
import { kinds, most } from '../../shared/types.ts'
import { adoptField } from '../actions/adopt.ts'
import { convertField, deleteField } from '../actions/fields.ts'
import { deleteType, editType, makeType, oneType, visibleTypes } from '../actions/types.ts'
import type { Tools } from '../tools.ts'
import { readBody, readQuery } from './input.ts'
import type { SignedIn } from './people.ts'
import { name } from './shapes.ts'

const line = (length: number) => z.string().trim().max(length, `can have up to ${length} characters`)

const field = z.strictObject({
  id: z.string().optional(),
  key: z.string().optional(),
  name,
  kind: z.enum(kinds),
  title: z.boolean().default(false),
  help: line(most.help).default(''),
  required: z.boolean().default(false),
  inList: z.boolean().default(false),
  hidden: z.boolean().default(false),
  running: z.boolean().default(false),
  default: z.unknown().optional(),
  options: z
    .array(z.strictObject({ id: z.string().optional(), name, hidden: z.boolean().default(false) }))
    .max(most.options)
    .optional(),
  unit: line(most.unit).optional(),
  to: z.array(z.string()).max(most.types).optional(),
  many: z.boolean().optional(),
})

const typeShape = z.strictObject({
  key: z.string().optional(),
  name,
  plural: name,
  icon: z.string().refine(isIcon, 'must be one of our icons, or an emoji'),
  color: z.enum(colors),
  private: z.boolean(),
  guidance: line(most.guidance).default(''),
  fields: z.array(field).min(1).max(most.fields),
})
const marker = z.number().int()
const changeShape = typeShape
  .extend({ guidance: line(most.guidance) })
  .partial()
  .extend({ marker })
const convertShape = z.strictObject({
  kind: z.enum(kinds),
  unit: line(most.unit).optional(),
  marker,
  apply: z.boolean(),
})
const adoptShape = z.strictObject({ ref: z.string().max(200), marker })
const deleteQuery = z.strictObject({ marker: z.coerce.number().int() })

export function typeRoutes(tools: Tools) {
  return new Hono<SignedIn>()
    .get('/types', async c => c.json({ items: await visibleTypes(tools, c.get('person')), next: null }))
    .post('/types', async c => c.json(await makeType(tools, c.get('person'), await readBody(c, typeShape)), 201))
    .get('/types/:id', async c => c.json(await oneType(tools, c.get('person'), c.req.param('id'))))
    .patch('/types/:id', async c =>
      c.json(await editType(tools, c.get('person'), c.req.param('id'), await readBody(c, changeShape))),
    )
    .delete('/types/:id', async c => {
      await deleteType(tools, c.get('person'), c.req.param('id'))
      return c.body(null, 204)
    })
    .post('/types/:id/extra-fields/adopt', async c =>
      c.json(await adoptField(tools, c.get('person'), c.req.param('id'), await readBody(c, adoptShape))),
    )
    .post('/types/:id/fields/:field/convert', async c => {
      const { id, field } = c.req.param()
      return c.json(await convertField(tools, c.get('person'), id, field, await readBody(c, convertShape)))
    })
    .delete('/types/:id/fields/:field', async c => {
      const { id, field } = c.req.param()
      await deleteField(tools, c.get('person'), id, field, readQuery(c, deleteQuery).marker)
      return c.body(null, 204)
    })
}
