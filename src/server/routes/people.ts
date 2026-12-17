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
import { about } from './about.ts'
import { invitation, listOf, member, newLink } from './answers.ts'
import { readBody, readQuery } from './input.ts'
import { access, anyPassword, email, list, listQuery, marker, name, newPassword } from './shapes.ts'
import { visitorOf } from './visitor.ts'

export type SignedIn = { Variables: { person: Person } }

const inviteShape = z.strictObject({ email, access })
const accessShape = z.strictObject({ access, marker })
const accountShape = z.strictObject({
  name: name.optional(),
  email: email.optional(),
  newPassword: newPassword.optional(),
  password: anyPassword.optional().describe('The one you have now'),
})

export function peopleRoutes(tools: Tools, proxies: number) {
  return new Hono<SignedIn>()
    .get(
      '/members',
      about('people', 'Everyone here, in the order they joined.', { query: listQuery, gives: listOf(member) }),
      async c =>
        c.json(await list(readQuery(c, listQuery), (after, limit) => people(tools, c.get('person'), after, limit))),
    )
    .get('/members/:id', about('people', 'One person.', { gives: member }), async c =>
      c.json(await onePerson(tools, c.get('person'), c.req.param('id'))),
    )
    .patch(
      '/members/:id',
      about('people', 'Changes what someone may do. Nobody can give more than they have, or change themselves.', {
        body: accessShape,
        gives: member,
      }),
      async c => {
        const { access, marker } = await readBody(c, accessShape)
        return c.json(await changeAccess(tools, c.get('person'), c.req.param('id'), access, marker))
      },
    )
    .delete('/members/:id', about('people', 'Removes someone. Their name stays on their work.'), async c => {
      await removePerson(tools, c.get('person'), c.req.param('id'))
      return c.body(null, 204)
    })
    .post(
      '/members/:id/password-link',
      about('people', 'Makes a link for a new password, which works for 7 days. The one before stops working.', {
        gives: newLink,
        isNew: true,
      }),
      async c => c.json(await helpWithPassword(tools, c.get('person'), c.req.param('id')), 201),
    )
    .delete('/members/:id/password-link', about('people', 'Cancels that link.'), async c => {
      await cancelPasswordLink(tools, c.get('person'), c.req.param('id'))
      return c.body(null, 204)
    })
    .get(
      '/invitations',
      about('people', 'Invitations that nobody has used yet, also those that ran out.', {
        query: listQuery,
        gives: listOf(invitation),
      }),
      async c =>
        c.json(
          await list(readQuery(c, listQuery), (after, limit) =>
            waitingInvitations(tools, c.get('person'), after, limit),
          ),
        ),
    )
    .post(
      '/invitations',
      about('people', 'Invites someone. The link works once, for 7 days.', {
        body: inviteShape,
        gives: newLink,
        isNew: true,
      }),
      async c => {
        const { email, access } = await readBody(c, inviteShape)
        return c.json(await invite(tools, c.get('person'), email, access), 201)
      },
    )
    .delete('/invitations/:id', about('people', 'Cancels an invitation.'), async c => {
      await cancelInvitation(tools, c.get('person'), c.req.param('id'))
      return c.body(null, 204)
    })
    .post(
      '/invitations/:id/replace',
      about('people', 'Makes a new link for an invitation. The one before stops working.', {
        gives: newLink,
        isNew: true,
      }),
      async c => c.json(await replaceInvitation(tools, c.get('person'), c.req.param('id')), 201),
    )
    .patch(
      '/account',
      about('own', 'Changes your own name, email or password. The last two need your current password.', {
        body: accountShape,
      }),
      async c => {
        await changeAccount(tools, c.get('person'), await readBody(c, accountShape), visitorOf(c, proxies))
        return c.body(null, 204)
      },
    )
}
