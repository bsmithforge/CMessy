// Works out who is asking and what they may do. Every request starts here.

import { type Access, can, covers, type Permission } from '../shared/access.ts'
import { Refused } from '../shared/errors.ts'
import type { User } from '../shared/people.ts'
import { brandsOf, findMember } from './data/people.ts'
import type { Tools } from './tools.ts'

export interface Person extends User {
  brand: { id: string; name: string }
  access: Access
  /** The session they are using now. */
  session: string
}

export interface Visit {
  person?: Person
  /** Passed on to the browser when the session was extended, or has ended. */
  cookies: string[]
}

/** Finds the person a request comes from. Their access is read each time, so changes apply at once. */
export async function whoIs({ db, sessions }: Tools, headers: Headers): Promise<Visit> {
  const { user, token, cookies } = await sessions.find(headers)
  const person = user && token && (await openBrand(db, user, token))
  return person ? { person, cookies } : { cookies }
}

async function openBrand(db: Tools['db'], user: string, session: string): Promise<Person | undefined> {
  const [brand] = await brandsOf(db, user)
  const member = brand && (await findMember(db, brand.id, user))
  return member && { id: member.id, name: member.name, email: member.email, access: member.access, brand, session }
}

/** Stops anyone without a permission. */
export function needs(person: Person, permission: Permission) {
  if (!can(person.access, permission))
    throw new Refused({ code: 'not_allowed', message: "You don't have permission to do this." })
}

/** Stops people from giving, or taking over, more access than they have themselves. */
export function needsToCover(person: Person, access: Access) {
  if (!covers(person.access, access))
    throw new Refused({ code: 'more_than_you_have', message: 'This is more access than you have yourself.' })
}

export const notFound = () => new Refused({ code: 'not_found', message: 'There is nothing at this address.' })
