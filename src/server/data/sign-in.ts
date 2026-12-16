// Passwords and sessions. Everything that depends on the sign-in library is here.

import { betterAuth } from 'better-auth'
import { hashPassword, verifyPassword } from 'better-auth/crypto'
import { isPostgres } from './column-types.ts'
import type { Database } from './database.ts'
import { newId } from './ids.ts'

export { hashPassword }

const day = 24 * 60 * 60

export interface Session {
  user: string
  token: string
  /** Set-Cookie headers to pass on to the browser. */
  cookies: string[]
}

export type Sessions = ReturnType<typeof createSessions>

export function createSessions(db: Database, secret: string, address: string) {
  const times = { createdAt: 'created_at', updatedAt: 'updated_at' }
  const library = betterAuth({
    baseURL: address || 'http://localhost',
    secret,
    database: { db, type: isPostgres(db) ? 'postgres' : 'sqlite' },
    emailAndPassword: { enabled: true, disableSignUp: true },
    user: { modelName: 'users', fields: { ...times, emailVerified: 'email_verified' } },
    session: {
      modelName: 'sessions',
      fields: {
        ...times,
        userId: 'user_id',
        expiresAt: 'expires_at',
        ipAddress: 'ip_address',
        userAgent: 'user_agent',
      },
      // Lasts 30 days from the last visit.
      expiresIn: 30 * day,
      updateAge: day,
    },
    account: {
      modelName: 'accounts',
      fields: {
        ...times,
        userId: 'user_id',
        accountId: 'account_id',
        providerId: 'provider_id',
        accessToken: 'access_token',
        refreshToken: 'refresh_token',
        idToken: 'id_token',
        accessTokenExpiresAt: 'access_token_expires_at',
        refreshTokenExpiresAt: 'refresh_token_expires_at',
      },
    },
    verification: { modelName: 'verifications', fields: { ...times, expiresAt: 'expires_at' } },
    advanced: {
      cookiePrefix: 'app',
      useSecureCookies: address.startsWith('https:'),
      database: { generateId: newId },
    },
    // Its own addresses aren't reachable, so its limits never run. See limits.ts for ours.
    rateLimit: { enabled: false },
    telemetry: { enabled: false },
    logger: { disabled: true },
  })

  // Only the cookie, so that people's addresses and browsers aren't kept with their session.
  const cookieIn = (headers: Headers) => new Headers({ cookie: headers.get('cookie') ?? '' })

  return {
    /** Checks an email and password. Takes as long for an unknown email as for a wrong password. */
    async start(email: string, password: string): Promise<Session | undefined> {
      try {
        const { response, headers: sent } = await library.api.signInEmail({
          body: { email, password },
          headers: new Headers(),
          returnHeaders: true,
        })
        return { user: response.user.id, token: response.token, cookies: sent.getSetCookie() }
      } catch (error) {
        if ((error as { status?: unknown }).status === 'UNAUTHORIZED') return undefined
        throw error
      }
    },

    /** Finds whose session a request belongs to. The cookies may extend it, or clear one that has ended. */
    async find(headers: Headers): Promise<Partial<Session> & { cookies: string[] }> {
      if (!headers.has('cookie')) return { cookies: [] }
      const { response, headers: sent } = await library.api.getSession({
        headers: cookieIn(headers),
        returnHeaders: true,
      })
      const cookies = sent.getSetCookie()
      return response ? { user: response.user.id, token: response.session.token, cookies } : { cookies }
    },

    async end(headers: Headers): Promise<string[]> {
      const { headers: sent } = await library.api.signOut({ headers: cookieIn(headers), returnHeaders: true })
      return sent.getSetCookie()
    },
  }
}

export async function isPasswordOf(db: Database, user: string, password: string) {
  const account = await db
    .selectFrom('accounts')
    .select('password')
    .where('user_id', '=', user)
    .where('provider_id', '=', 'credential')
    .executeTakeFirst()
  return account?.password ? verifyPassword({ hash: account.password, password }) : false
}

/** Sets a new password and signs the person out everywhere, except in one session if given. */
export async function changePassword(db: Database, user: string, hash: string, keep = '') {
  await db
    .updateTable('accounts')
    .set({ password: hash, updated_at: new Date().toISOString() })
    .where('user_id', '=', user)
    .where('provider_id', '=', 'credential')
    .execute()
  await endSessions(db, user, keep)
}

export async function endSessions(db: Database, user: string, keep = '') {
  await db.deleteFrom('sessions').where('user_id', '=', user).where('token', '!=', keep).execute()
}
