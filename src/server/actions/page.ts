// Where a page of a list ends, as text that comes back for the next page.

import { Refused } from '../../shared/errors.ts'

export interface Page {
  after: string
  limit: number
}
export type Place = (string | number)[]

export const wrongPlace = () =>
  new Refused({ code: 'invalid_value', field: 'after', message: 'This is not where a page of this list ends.' })

export const writePlace = (place: Place | null) => place && Buffer.from(JSON.stringify(place)).toString('base64url')

export function readPage({ after, limit }: Page): { after: Place | null; limit: number } {
  if (!after) return { after: null, limit }
  try {
    const place = JSON.parse(Buffer.from(after, 'base64url').toString())
    if (Array.isArray(place)) return { after: place, limit }
  } catch {}
  throw wrongPlace()
}
