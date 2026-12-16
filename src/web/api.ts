// Talks to the server. Every failure arrives in the same form, whatever caused it.

import { type Problem, Refused } from '../shared/errors.ts'

export async function ask<T>(path: string, options?: RequestInit): Promise<T> {
  const answer = await fetch(`/api/v1${path}`, options)
  const body = (await answer.json().catch(() => undefined)) as { errors?: [Problem] } | undefined
  if (answer.ok) return body as T
  throw new Refused(
    ...(body?.errors ?? [{ code: 'unexpected', message: `The server answered with ${answer.status}.` }]),
  )
}
