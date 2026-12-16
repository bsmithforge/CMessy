import { setTimeout as pause } from 'node:timers/promises'
import { expect, test, vi } from 'vitest'
import type { Database } from '../../src/server/data/database.ts'
import { addJob, claimJob } from '../../src/server/data/jobs.ts'
import { runNext, startJobs } from '../../src/server/jobs.ts'
import { onBothEngines } from './engines.ts'

vi.spyOn(console, 'log').mockImplementation(() => {})
const all = (db: Database) => db.selectFrom('jobs').selectAll().execute()
const minutesAway = (time: string | null) => Math.round((Date.parse(time!) - Date.now()) / 60_000)

onBothEngines('jobs', db => {
  test('runs what is due, oldest first, and leaves the rest', async () => {
    const seen: unknown[] = []
    const kinds = {
      note: {
        run: async (_: Database, details: unknown) => {
          seen.push(details)
        },
      },
    }
    await addJob(db(), { kind: 'note', details: { n: 2 }, at: new Date(Date.now() - 1000) })
    await addJob(db(), { kind: 'note', details: { n: 1 }, at: new Date(Date.now() - 2000) })
    await addJob(db(), { kind: 'note', details: { n: 3 }, at: new Date(Date.now() + 60_000) })
    while (await runNext(db(), kinds)) {
      /* until none are due */
    }
    expect(seen).toEqual([{ n: 1 }, { n: 2 }])
    expect(await all(db())).toHaveLength(1)
  })

  test('a job is tried again if the app stopped before finishing it', async () => {
    await addJob(db(), { kind: 'note' })
    const first = await claimJob(db(), 60_000)
    expect(await claimJob(db(), 60_000)).toBeUndefined()
    await db()
      .updateTable('jobs')
      .set({ claimed_until: new Date(Date.now() - 1).toISOString() })
      .execute()
    expect(await claimJob(db(), 60_000)).toEqual({ ...first, attempts: 2 })
  })

  test('a job that fails waits longer each time, then is kept but never tried again', async () => {
    const kinds = {
      bad: {
        run: async () => {
          throw new Error('no luck')
        },
      },
    }
    await addJob(db(), { kind: 'bad' })
    const waits = []
    for (let i = 0; i < 8; i++) {
      await db()
        .updateTable('jobs')
        .set({ run_at: new Date(Date.now() - 1).toISOString() })
        .execute()
      await runNext(db(), kinds)
      const [job] = await all(db())
      waits.push(job!.run_at && minutesAway(job!.run_at))
    }
    expect(waits).toEqual([1, 2, 4, 8, 16, 32, 64, null])
    expect(await all(db())).toMatchObject([{ error: 'no luck', attempts: 8 }])
    expect(await runNext(db(), kinds)).toBe(false)
  })

  test('a repeating job exists once, and comes back after it runs', async () => {
    let runs = 0
    const kinds = {
      tidy: {
        every: 3_600_000,
        run: async () => {
          runs++
        },
      },
    }
    for (let i = 0; i < 2; i++) {
      const stop = await startJobs(db(), kinds, 5)
      await pause(60)
      await stop()
    }
    expect(runs).toBe(1)
    const jobs = await all(db())
    expect(jobs).toHaveLength(1)
    expect(minutesAway(jobs[0]!.run_at)).toBe(60)
  })

  test('stopping waits for the current job', async () => {
    let finished = false
    const kinds = {
      slow: {
        run: async () => {
          await pause(80)
          finished = true
        },
      },
    }
    await addJob(db(), { kind: 'slow' })
    const stop = await startJobs(db(), kinds, 5)
    await pause(30)
    await stop()
    expect(finished).toBe(true)
    expect(await all(db())).toHaveLength(0)
  })
})
