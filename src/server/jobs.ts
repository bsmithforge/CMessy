// Runs background work, one job at a time.

import { setTimeout as pause } from 'node:timers/promises'
import type { Database } from './data/database.ts'
import { addJob, claimJob, putBackJob, removeJob } from './data/jobs.ts'
import { say } from './problem.ts'

export interface JobKind {
  /** May run twice if the app stops halfway, so doing it again must be harmless. */
  run(db: Database, details: unknown): Promise<void>
  /** Repeats this many milliseconds after it finishes. */
  every?: number
}

const minute = 60_000
const mostAttempts = 8

/** Starts looking for work. The result stops it, once the current job is finished. */
export async function startJobs(db: Database, kinds: Record<string, JobKind>, lookEvery = 5000) {
  for (const [kind, { every }] of Object.entries(kinds)) if (every) await addJob(db, { kind, key: kind })

  const stopping = new AbortController()
  const { signal } = stopping
  const working = (async () => {
    while (!signal.aborted) {
      const found = await runNext(db, kinds).catch(error => {
        say(`Background work failed: ${(error as Error).message}`)
        return false
      })
      if (!found) await pause(lookEvery, undefined, { signal }).catch(() => {})
    }
  })()

  return async () => {
    stopping.abort()
    await working
  }
}

/** Runs one job if any is due. Returns whether there was one. */
export async function runNext(db: Database, kinds: Record<string, JobKind>): Promise<boolean> {
  const job = await claimJob(db, 5 * minute)
  if (!job) return false
  const kind = kinds[job.kind]
  try {
    if (!kind) throw new Error(`There is no job called "${job.kind}".`)
    await kind.run(db, job.details)
    if (kind.every) await putBackJob(db, job.id, { at: new Date(Date.now() + kind.every), attempts: 0 })
    else await removeJob(db, job.id)
  } catch (problem) {
    const error = (problem as Error).message
    const tryAgain = kind !== undefined && (kind.every !== undefined || job.attempts < mostAttempts)
    // Waits 1, 2, 4 and so on up to 64 minutes.
    const at = tryAgain ? new Date(Date.now() + minute * 2 ** Math.min(job.attempts - 1, 6)) : undefined
    say(
      `The job "${job.kind}" failed: ${error} ${at ? `Trying again at ${at.toISOString()}.` : 'It will not be tried again.'}`,
    )
    await putBackJob(db, job.id, { at, attempts: job.attempts, error })
  }
  return true
}
