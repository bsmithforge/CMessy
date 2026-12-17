// Addresses that work without being signed in.

import { type Context, Hono } from 'hono'
import { z } from 'zod'
import { Refused } from '../../shared/errors.ts'
import { whoIs } from '../access.ts'
import { openLogo } from '../actions/brand.ts'
import { isWell } from '../actions/health.ts'
import { choosePassword, describeLink, join } from '../actions/links.ts'
import { describeSession, signIn, signOut } from '../actions/session.ts'
import { setUp } from '../actions/setup.ts'
import type { Tools } from '../tools.ts'
import { about } from './about.ts'
import { linkPurpose, session } from './answers.ts'
import { sendContent } from './files.ts'
import { readBody } from './input.ts'
import { anyPassword, email, name, newPassword, timeZone, token } from './shapes.ts'
import { visitorOf } from './visitor.ts'

const setupShape = z.strictObject({
  code: z.string().trim().min(1).max(200).describe('From the log of the server'),
  place: name.describe('What to call this place'),
  name: name.describe('Your own name'),
  email,
  password: newPassword,
  timeZone,
})
const signInShape = z.strictObject({ email: z.string().trim().toLowerCase().min(1).max(254), password: anyPassword })
const linkShape = z.strictObject({ token })
const joinShape = z.strictObject({ token, name: name.optional(), password: anyPassword })
const passwordShape = z.strictObject({ token, password: newPassword })

/** Hands new session cookies to the browser. */
export function keep(c: Context, { cookies }: { cookies: string[] }) {
  for (const cookie of cookies) c.header('Set-Cookie', cookie, { append: true })
}

export function openRoutes(tools: Tools, proxies: number) {
  const started = (c: Context, session: { cookies: string[] }) => {
    keep(c, session)
    return c.body(null, 204)
  }

  return (
    new Hono()
      .get(
        '/health',
        about('open', 'Whether the app and its database are working.', {
          gives: z.strictObject({ status: z.literal('ok') }),
        }),
        async c => {
          if (!(await isWell(tools))) throw new Refused({ code: 'not_ready', message: "The database isn't answering." })
          return c.json({ status: 'ok' })
        },
      )
      .get(
        '/session',
        about('open', 'Who you are, and what the interface needs to open with.', { gives: session }),
        async c => {
          const visit = await whoIs(tools, c.req.raw.headers)
          keep(c, visit)
          return c.json(await describeSession(tools, visit))
        },
      )
      // Each logo has an address of its own, so browsers can keep it.
      .get(
        '/logo/:id',
        about('open', 'The logo. Its address is in the session.', { givesFile: 'a picture' }),
        async c => sendContent(c, await openLogo(tools, c.req.param('id')), 'public, max-age=31536000, immutable'),
      )
      .post(
        '/session',
        about('open', 'Signs you in. The session is kept in a cookie.', { body: signInShape }),
        async c => {
          const { email, password } = await readBody(c, signInShape)
          return started(c, await signIn(tools, email, password, visitorOf(c, proxies)))
        },
      )
      .delete('/session', about('open', 'Signs you out.'), async c =>
        started(c, { cookies: await signOut(tools, c.req.raw.headers) }),
      )
      .post(
        '/setup',
        about('open', 'Sets up a new install and makes you its Owner. Works once, with the code from the log.', {
          body: setupShape,
        }),
        async c => started(c, await setUp(tools, await readBody(c, setupShape), visitorOf(c, proxies))),
      )
      .post(
        '/links/check',
        about('open', 'What an invitation or password link is for. Looking never uses it up.', {
          body: linkShape,
          gives: linkPurpose,
        }),
        async c => c.json(await describeLink(tools, (await readBody(c, linkShape)).token)),
      )
      .post(
        '/links/join',
        about('open', 'Accepts an invitation and signs you in. Someone who has an account gives its password.', {
          body: joinShape,
        }),
        async c => started(c, await join(tools, await readBody(c, joinShape), visitorOf(c, proxies))),
      )
      .post(
        '/links/new-password',
        about('open', 'Sets a new password with a link, and signs you in.', { body: passwordShape }),
        async c => {
          const { token, password } = await readBody(c, passwordShape)
          return started(c, await choosePassword(tools, token, password))
        },
      )
  )
}
