// Who has which entry open right now. Only kept in memory, because a minute later it is of no use.

import type { Opening } from '../../shared/entries.ts'
import type { Person } from '../access.ts'
import type { Tools } from '../tools.ts'
import { type Asked, markerOf, openEntry } from './entries.ts'

/** Two visits can be missed before someone counts as gone. Screens ask every 20 seconds. */
const lasts = 50_000

interface Visitor {
  id: string
  name: string
  until: number
}
export type Openings = Map<string, Visitor[]>

/** Says that this person still has an entry open. Returns who else does, and whether it is still the same. */
export async function stayIn({ db, openings }: Tools, person: Person, id: string, asked?: Asked): Promise<Opening> {
  const { entry } = await openEntry(db, person, id, 'view', asked)
  const now = Date.now()
  for (const [each, visitors] of openings) {
    const left = visitors.filter(({ until }) => until > now)
    if (left.length) openings.set(each, left)
    else openings.delete(each)
  }
  const others = (openings.get(id) ?? []).filter(each => each.id !== person.id)
  openings.set(id, [...others, { id: person.id, name: person.name, until: now + lasts }])
  return { others: others.map(({ id, name }) => ({ id, name })), marker: markerOf(entry) }
}

/** Says nothing about whether there is such an entry. */
export function leave({ openings }: Tools, person: Person, id: string) {
  const left = openings.get(id)?.filter(each => each.id !== person.id) ?? []
  if (left.length) openings.set(id, left)
  else openings.delete(id)
}
