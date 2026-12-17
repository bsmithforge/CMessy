// The address for who did what.

import { Hono } from 'hono'
import { z } from 'zod'
import { subjects } from '../../shared/activity.ts'
import { activityOf } from '../actions/activity.ts'
import type { Tools } from '../tools.ts'
import { about } from './about.ts'
import { activityItem, listOf } from './answers.ts'
import { readQuery } from './input.ts'
import type { SignedIn } from './people.ts'
import { list, listQuery } from './shapes.ts'

const query = listQuery.extend({
  about: z.enum(subjects).optional(),
  by: z.string().max(100).optional().describe('The ID of a person'),
})

export const activityRoutes = (tools: Tools) =>
  new Hono<SignedIn>().get(
    '/activity',
    about('own', 'Who did what, the newest first. Only about what you can see.', {
      query,
      gives: listOf(activityItem),
    }),
    async c => {
      const { about, by, ...page } = readQuery(c, query)
      const read = (after: string, limit: number) => activityOf(tools, c.get('person'), { about, by, after, limit })
      return c.json(await list(page, read))
    },
  )
