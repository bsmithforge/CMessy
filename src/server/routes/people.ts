// Addresses for people, invitations and your own account.

import { Hono } from 'hono'
import { z } from 'zod'
import type { Person } from '../access.ts'
import { changeAccount } from '../actions/account.ts'
import { cancelInvitation, invite, replaceInvitation, waitingInvitations } from '../actions/invitations.ts'
import {
  cancelPasswordLink,
  changeAccess,
  helpWithPassword,
  onePerson,
  people,
  removePerson,
} from '../actions/members.ts'
import type { Tools } from '../tools.ts'
import { readBody, readQuery } from './input.ts'
import { access, anyPassword, email, list, listQuery, name, newPassword } from './shapes.ts'
import { visitorOf } from './visitor.ts'

export type SignedIn = { Variables: { person: Person } }

const inviteShape = z.strictObject({ email, access })
const accessShape = z.strictObject({ access, marker: z.number().int() })
const accountShape = z.strictObject({
  name: name.optional(),
  email: email.optional(),
  newPassword: newPassword.optional(),
  password: anyPassword.optional(),
})

export function peopleRoutes(tools: Tools, proxies: number) {
  return new Hono<SignedIn>()
    .get('/members', async c =>
      c.json(await list(readQuery(c, listQuery), (after, limit) => people(tools, c.get('person'), after, limit))),
    )
    .get('/members/:id', async c => c.json(await onePerson(tools, c.get('person'), c.req.param('id'))))
    .patch('/members/:id', async c => {
      const { access, marker } = await readBody(c, accessShape)
      return c.json(await changeAccess(tools, c.get('person'), c.req.param('id'), access, marker))
    })
    .delete('/members/:id', async c => {
      await removePerson(tools, c.get('person'), c.req.param('id'))
      return c.body(null, 204)
    })
    .post('/members/:id/password-link', async c =>
      c.json(await helpWithPassword(tools, c.get('person'), c.req.param('id')), 201),
    )
    .delete('/members/:id/password-link', async c => {
      await cancelPasswordLink(tools, c.get('person'), c.req.param('id'))
      return c.body(null, 204)
    })
    .get('/invitations', async c =>
      c.json(
        await list(readQuery(c, listQuery), (after, limit) => waitingInvitations(tools, c.get('person'), after, limit)),
      ),
    )
    .post('/invitations', async c => {
      const { email, access } = await readBody(c, inviteShape)
      return c.json(await invite(tools, c.get('person'), email, access), 201)
    })
    .delete('/invitations/:id', async c => {
      await cancelInvitation(tools, c.get('person'), c.req.param('id'))
      return c.body(null, 204)
    })
    .post('/invitations/:id/replace', async c =>
      c.json(await replaceInvitation(tools, c.get('person'), c.req.param('id')), 201),
    )
    .patch('/account', async c => {
      await changeAccount(tools, c.get('person'), await readBody(c, accountShape), visitorOf(c, proxies))
      return c.body(null, 204)
    })
}
