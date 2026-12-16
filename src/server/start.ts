// Starts and stops the app.

import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { serve } from '@hono/node-server'
import { looksTemporary, openFolder } from './data/folder.ts'
import { type JobKind, startJobs } from './jobs.ts'
import { CannotRun, say } from './problem.ts'
import { createApp } from './routes/app.ts'
import type { Settings } from './settings.ts'

const jobs: Record<string, JobKind> = {}

/** Starts everything. Returns the port, and a way to stop that lets open work finish. */
export async function start(settings: Settings, webFolder: string) {
  if (looksTemporary(settings.folder))
    say(
      `WARNING: ${settings.folder} is inside the container, so everything will be lost when the container is replaced. Attach a volume there.`,
    )
  const folder = await openFolder(settings.folder, settings.secret)

  const app = createApp(folder.db, webFolder)
  const server = await new Promise<Server>((ready, failed) => {
    const server = serve({ fetch: app.fetch, port: settings.port }, () => ready(server)) as Server
    server.once('error', failed)
  }).catch(async error => {
    await folder.close()
    throw error.code === 'EADDRINUSE'
      ? new CannotRun(`Port ${settings.port} is already in use. Stop the other program, or set PORT to another number.`)
      : error
  })
  const stopJobs = await startJobs(folder.db, jobs)

  return {
    port: (server.address() as AddressInfo).port,
    async stop() {
      const closed = new Promise(done => server.close(done))
      server.closeIdleConnections()
      await Promise.all([closed, stopJobs()])
      await folder.close()
    },
  }
}
