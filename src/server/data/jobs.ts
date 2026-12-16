// The queue of background work.

import { randomUUID } from 'node:crypto'
import { type Database, save } from './database.ts'
import { readJson } from './tables.ts'

export interface Job {
  id: string
  kind: string
  details: unknown
  attempts: number
}

export interface NewJob {
  kind: string
  details?: unknown
  at?: Date
  /** A second job with the same key is ignored while the first is waiting. */
  key?: string
}

export async function addJob(db: Database, { kind, details = {}, at = new Date(), key }: NewJob) {
  await db
    .insertInto('jobs')
    .values({ id: randomUUID(), kind, key: key ?? null, details: JSON.stringify(details), run_at: at.toISOString() })
    .onConflict(conflict => conflict.column('key').doNothing())
    .execute()
}

/** Takes the next job that is due. If the app stops before finishing it, the claim runs out and it is tried again. */
export function claimJob(db: Database, forMs: number): Promise<Job | undefined> {
  return save(db, async db => {
    const now = new Date()
    const job = await db
      .selectFrom('jobs')
      .select(['id', 'kind', 'details', 'attempts'])
      .where('run_at', '<=', now.toISOString())
      .where(where => where.or([where('claimed_until', 'is', null), where('claimed_until', '<', now.toISOString())]))
      .orderBy('run_at')
      .orderBy('id')
      .limit(1)
      .executeTakeFirst()
    if (!job) return undefined
    const attempts = job.attempts + 1
    await db
      .updateTable('jobs')
      .set({ attempts, claimed_until: new Date(now.getTime() + forMs).toISOString() })
      .where('id', '=', job.id)
      .execute()
    return { ...job, attempts, details: readJson(job.details) }
  })
}

export async function removeJob(db: Database, id: string) {
  await db.deleteFrom('jobs').where('id', '=', id).execute()
}

/** Sets when a job runs next. Without a time it is kept, with its error, but never runs again. */
export async function putBackJob(db: Database, id: string, next: { at?: Date; attempts: number; error?: string }) {
  await db
    .updateTable('jobs')
    .set({
      run_at: next.at?.toISOString() ?? null,
      claimed_until: null,
      attempts: next.attempts,
      error: next.error ?? null,
    })
    .where('id', '=', id)
    .execute()
}
