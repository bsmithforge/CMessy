import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { statSync } from 'node:fs'
import { type AddressInfo, createServer } from 'node:net'
import { expect, onTestFinished, test } from 'vitest'
import { openFolder, places } from '../../src/server/data/folder.ts'
import { temporaryFolder } from './temporary.ts'

/** Runs the app, or another script, as its own process. */
function run(env: Record<string, string>, args: string[] = [], script = 'src/server/main.ts') {
  const child = spawn(process.execPath, [script, ...args], { env: { PATH: process.env.PATH!, ...env } })
  onTestFinished(() => {
    child.kill('SIGKILL')
  })
  let output = ''
  for (const stream of [child.stdout, child.stderr])
    stream.on('data', text => {
      output += text
    })
  const ended = once(child, 'exit').then(([code]) => code as number | null)
  return {
    child,
    ended,
    output: () => output,
    async until(words: string) {
      while (!output.includes(words)) {
        if (child.exitCode !== null) throw new Error(`Ended early: ${output}`)
        await new Promise(resolve => setTimeout(resolve, 10))
      }
    },
  }
}

async function freePort() {
  const server = createServer().listen(0)
  await once(server, 'listening')
  const { port } = server.address() as AddressInfo
  server.close()
  return String(port)
}

test('starts, answers, and stops when asked', async () => {
  const env = { DATA_DIR: temporaryFolder(), PORT: await freePort() }
  const app = run(env)
  await app.until('ready at')
  // This connection stays open, and must not hold up stopping.
  expect(await (await fetch(`http://localhost:${env.PORT}/api/v1/health`)).json()).toEqual({ status: 'ok' })
  const asked = Date.now()
  app.child.kill('SIGTERM')
  expect(await app.ended).toBe(0)
  expect(Date.now() - asked).toBeLessThan(2000)
})

test('being killed halfway through a save undoes that save, and nothing else', async () => {
  const folder = temporaryFolder()
  const app = run({}, [folder], 'test/server/half-a-save.ts')
  await app.until('halfway')
  expect(statSync(`${places(folder).database}-wal`).size).toBeGreaterThan(1_000_000)
  app.child.kill('SIGKILL')
  await app.ended

  const { db, close } = await openFolder(folder)
  const settings = await db.selectFrom('install_settings').select('name').where('name', '!=', 'copies').execute()
  expect(settings).toEqual([{ name: 'finished' }])
  await close()
})

test('backs up while running, and restores once stopped', async () => {
  const env = { DATA_DIR: temporaryFolder(), PORT: await freePort() }
  const app = run(env)
  await app.until('ready at')
  const backup = run(env, ['backup'])
  expect(await backup.ended).toBe(0)
  const name = /backups\/(\S+)/.exec(backup.output())![1]!

  const tooSoon = run(env, ['restore', name])
  expect(await tooSoon.ended).toBe(1)
  expect(tooSoon.output()).toContain('Stop it first')

  app.child.kill('SIGTERM')
  await app.ended
  const restore = run(env, ['restore', name])
  expect([await restore.ended, restore.output()]).toEqual([0, expect.stringContaining('Restored')])
})

test('shows the setup code until it is used, and then lets a locked-out Owner back in', async () => {
  const env = { DATA_DIR: temporaryFolder(), PORT: await freePort() }
  const ask = (path: string, body: object) =>
    fetch(`http://localhost:${env.PORT}/api/v1${path}`, { method: 'POST', body: JSON.stringify(body) })
  const codeIn = async (app: ReturnType<typeof run>) => {
    await app.until('setup code is')
    return /setup code is (\S+)/.exec(app.output())![1]!
  }
  const stop = async (app: ReturnType<typeof run>) => {
    app.child.kill('SIGTERM')
    await app.ended
  }

  const first = run(env)
  const code = await codeIn(first)
  await stop(first)
  const second = run(env)
  expect(await codeIn(second)).toBe(code)
  const person = { name: 'Sam', email: 'sam@example.com', password: 'a long password' }
  expect((await ask('/setup', { ...person, code, place: 'Harbour', timeZone: 'UTC' })).status).toBe(204)

  const reset = run(env, ['reset-password', 'sam@example.com'])
  expect(await reset.ended).toBe(0)
  const token = /new-password#(\S+)/.exec(reset.output())![1]!
  expect((await ask('/links/new-password', { token, password: 'another password' })).status).toBe(204)
  await stop(second)

  const third = run({ ...env, APP_SECRET: 'x'.repeat(32), APP_URL: 'http://things.example' })
  await third.until('ready at')
  expect(third.output()).not.toContain('setup code')
  expect(third.output()).toContain('everyone has to sign in again')
  expect(third.output()).toContain('passwords can be read on the way')
  await stop(third)
})

test('explains in plain words why it will not start', async () => {
  const busy = createServer().listen(0)
  await once(busy, 'listening')
  onTestFinished(() => {
    busy.close()
  })
  const PORT = String((busy.address() as AddressInfo).port)
  for (const [env, args, words] of [
    [{ PORT: 'x', APP_URL: 'y' }, [], 'These settings need fixing'],
    [{ DATA_DIR: temporaryFolder(), PORT }, [], 'already in use'],
    [{ DATA_DIR: '/dev/null/data' }, [], "can't write to its data folder"],
    [{ DATA_DIR: temporaryFolder() }, ['backup'], 'no PocketOrganizer database'],
    [{ DATA_DIR: temporaryFolder() }, ['reset-password', 'a@example.com'], 'no PocketOrganizer database'],
    [{ DATA_DIR: temporaryFolder() }, ['strat'], 'Usage:'],
  ] as [Record<string, string>, string[], string][]) {
    const app = run(env, args)
    expect(await app.ended).toBe(1)
    expect(app.output()).toContain(words)
    expect(app.output()).not.toContain('    at ')
  }
})
