// Talks to the server. Every failure arrives in the same form, whatever caused it.

import { MutationCache, QueryCache, QueryClient, useQuery } from '@tanstack/react-query'
import { type Problem, Refused } from '../shared/errors.ts'
import type { List, Session } from '../shared/people.ts'
import type { EntryType } from '../shared/types.ts'

export async function ask<T>(path: string, options?: RequestInit): Promise<T> {
  const answer = await fetch(`/api/v1${path}`, options)
  const body = (await answer.json().catch(() => undefined)) as { errors?: [Problem] } | undefined
  if (answer.ok) return body as T
  throw new Refused(
    ...(body?.errors ?? [{ code: 'unexpected', message: `The server answered with ${answer.status}.` }]),
  )
}

export const send = <T = void>(method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: object) =>
  ask<T>(path, body ? { method, body: JSON.stringify(body) } : { method })

const isAbout = (error: unknown, code: Problem['code']) =>
  error instanceof Refused && error.problems.some(each => each.code === code)

/** Signed out somewhere else, or removed. Asking again who this is brings up the right screen. */
const checkSession = (error: unknown) => {
  if (isAbout(error, 'not_signed_in')) refreshSession().catch(() => {})
}

export const queries = new QueryClient({
  queryCache: new QueryCache({ onError: checkSession }),
  mutationCache: new MutationCache({ onError: checkSession }),
  defaultOptions: {
    queries: {
      // Trying again helps when the server is away, but not when it has said no.
      retry: (count, error) => count < 2 && (!(error instanceof Refused) || isAbout(error, 'unexpected')),
    },
  },
})

export const useSession = () => useQuery({ queryKey: ['session'], queryFn: () => ask<Session>('/session') })

/** Every type this person can see, by name. */
export const useTypes = () =>
  useQuery({
    queryKey: ['types'],
    queryFn: () => ask<List<EntryType>>('/types'),
    select: ({ items }) => items.toSorted((a, b) => a.plural.localeCompare(b.plural, undefined, { numeric: true })),
  })

/** After someone changed types, which can also change what they may do with them. */
export async function refreshAccess() {
  const session = ask<Session>('/session').then(session => queries.setQueryData(['session'], session))
  await Promise.all([session, queries.invalidateQueries({ queryKey: ['types'] })])
}

/** Finds out again who is signed in, and forgets everything the person before could see. */
export async function refreshSession() {
  const session = await ask<Session>('/session')
  queries.setQueryData(['session'], session)
  queries.removeQueries({ predicate: each => each.queryKey[0] !== 'session' })
  return session
}
