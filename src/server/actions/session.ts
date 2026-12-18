// Signing in and out.

import { Refused } from '../../shared/errors.ts'
import type { Session } from '../../shared/people.ts'
import { showAccess, type Visit } from '../access.ts'
import { record } from '../data/activity.ts'
import { brandsOf, firstBrand } from '../data/people.ts'
import { endSessions } from '../data/sign-in.ts'
import type { Tools } from '../tools.ts'
import { lookOf } from './brand.ts'
import { tryPassword } from './tries.ts'

/** Tells the interface what to open with. */
export async function describeSession({ db, themes, mostUpload }: Tools, { person }: Visit): Promise<Session> {
  if (person) {
    const { id, name, email, access, brand } = person
    return {
      state: 'signed_in',
      place: brand.name,
      look: lookOf(brand),
      themes: await themes.list(),
      timeZone: brand.timeZone,
      person: { id, name, email },
      access: showAccess(person, access),
      mostUpload,
      languages: brand.languages,
      language: brand.language,
    }
  }
  const brand = await firstBrand(db)
  if (!brand) return { state: 'setup' }
  return { state: 'signed_out', place: brand.name, look: lookOf(brand), themes: await themes.list() }
}

export async function signIn({ db, sessions }: Tools, email: string, password: string, visitor: string) {
  const session = await tryPassword(db, email, visitor, () => sessions.start(email, password))
  if (!session) throw new Refused({ code: 'wrong_sign_in', message: "That email and password don't match." })
  const [brand] = await brandsOf(db, session.user)
  if (!brand) {
    // Someone who was removed. Their account only keeps their name on their work.
    await endSessions(db, session.user)
    throw new Refused({ code: 'not_allowed', message: 'This account no longer has access to anything here.' })
  }
  await record(db, { action: 'signed_in', brand: brand.id, user: session.user })
  return session
}

export const signOut = ({ sessions }: Tools, headers: Headers) => sessions.end(headers)
