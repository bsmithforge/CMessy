// Addresses that work without being signed in.

import { type Context, Hono } from 'hono'
import { z } from 'zod'
import { Refused } from '../../shared/errors.ts'
import { whoIs } from '../access.ts'
import { isWell } from '../actions/health.ts'
import { choosePassword, describeLink, join } from '../actions/links.ts'
import { describeSession, signIn, signOut } from '../actions/session.ts'
import { setUp } from '../actions/setup.ts'
import type { Tools } from '../tools.ts'
import { readBody } from './input.ts'
import { anyPassword, email, name, newPassword, token } from './shapes.ts'
import { visitorOf } from './visitor.ts'

const isTimeZone = (value: string) => {
  try {
    return Boolean(new Intl.DateTimeFormat('en', { timeZone: value }))
  } catch {
    return false
  }
}

const setupShape = z.strictObject({
  code: z.string().trim().min(1).max(200),
  place: name,
  name,
  email,
  password: newPassword,
  timeZone: z.string().refine(isTimeZone, 'must be a time zone, such as Europe/Paris'),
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

  return new Hono()
    .get('/health', async c => {
      if (!(await isWell(tools))) throw new Refused({ code: 'not_ready', message: "The database isn't answering." })
      return c.json({ status: 'ok' })
    })
    .get('/session', async c => {
      const visit = await whoIs(tools, c.req.raw.headers)
      keep(c, visit)
      return c.json(await describeSession(tools, visit))
    })
    .post('/session', async c => {
      const { email, password } = await readBody(c, signInShape)
      return started(c, await signIn(tools, email, password, visitorOf(c, proxies)))
    })
    .delete('/session', async c => started(c, { cookies: await signOut(tools, c.req.raw.headers) }))
    .post('/setup', async c => started(c, await setUp(tools, await readBody(c, setupShape), visitorOf(c, proxies))))
    .post('/links/check', async c => c.json(await describeLink(tools, (await readBody(c, linkShape)).token)))
    .post('/links/join', async c => started(c, await join(tools, await readBody(c, joinShape), visitorOf(c, proxies))))
    .post('/links/new-password', async c => {
      const { token, password } = await readBody(c, passwordShape)
      return started(c, await choosePassword(tools, token, password))
    })
}
