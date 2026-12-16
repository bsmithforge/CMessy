// What several requests have in common.

import { z } from 'zod'
import { levels, permissions, roles } from '../../shared/access.ts'
import { type List, leastPassword } from '../../shared/people.ts'
import { tests } from '../../shared/views.ts'

export const name = z.string().trim().min(1).max(100, 'can have up to 100 characters')
export const email = z
  .string()
  .trim()
  .toLowerCase()
  .min(1)
  .max(254)
  .pipe(z.email('must be an email address, such as sam@example.com'))
/** For signing in, where a short password is simply a wrong one. */
export const anyPassword = z.string().min(1).max(200)
export const newPassword = z.string().min(leastPassword).max(200, 'can have up to 200 characters')
export const token = z.string().min(1).max(100)
export const access = z.strictObject({
  role: z.enum(roles),
  usual: z.enum(levels),
  permissions: z.array(z.enum(permissions)),
  // Always needed, so that leaving it out can't give someone back what was taken from them.
  types: z.record(z.string(), z.enum(levels)),
})

const order = z.strictObject({ field: z.string().max(200), down: z.boolean().optional() })
/** How a list is filtered, sorted and grouped. Whether that fits the type is checked later. */
export const shape = z.strictObject({
  match: z.enum(['all', 'any']).default('all'),
  conditions: z
    .array(z.strictObject({ field: z.string().max(200), is: z.enum(tests), value: z.unknown().optional() }))
    .default([]),
  sort: z.array(order).default([]),
  group: order.nullable().default(null),
  columns: z.array(z.string().max(200)).nullable().default(null),
})

export const limit = z.coerce.number().int().min(1).max(100).default(50)
/** Lists come 50 at a time. */
export const listQuery = z.strictObject({
  after: z.string().max(100).default(''),
  limit,
})
type Page<Item> = (after: string, limit: number) => Promise<Item[]>

export async function list<Item extends { id: string }>(
  { after, limit }: z.output<typeof listQuery>,
  read: Page<Item>,
): Promise<List<Item>> {
  // One more than asked for shows whether there is a next page.
  const found = await read(after, limit + 1)
  const items = found.slice(0, limit)
  return { items, next: found.length > limit ? items.at(-1)!.id : null }
}
