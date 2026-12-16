// Builds the real image and follows the steps in docs/running.md. Needs Docker.

import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { afterAll, beforeAll, expect, test } from 'vitest'

const run = promisify(execFile)
const root = new URL('../../', import.meta.url).pathname
const project = `pocketorganizer-test-${randomUUID().slice(0, 8)}`
const copies = mkdtempSync(join(tmpdir(), 'pocketorganizer-container-'))
const port = 3919

async function docker(...args: string[]) {
  const env = { ...process.env, PORT: String(port) }
  const { stdout, stderr } = await run('docker', args, { cwd: root, env, maxBuffer: 1e8 })
  return (stdout + stderr).trim()
}
const compose = (...args: string[]) => docker('compose', '-p', project, ...args)

async function ready() {
  for (const end = Date.now() + 15_000; Date.now() < end; ) {
    const answer = await fetch(`http://localhost:${port}/api/v1/health`).catch(() => undefined)
    if (answer?.ok) return
    await new Promise(resolve => setTimeout(resolve, 20))
  }
  throw new Error(`Not ready:\n${await compose('logs')}`)
}

/** The secret is made once for each install, so it shows which data is in use. */
const secret = () => compose('exec', '-T', 'pocketorganizer', 'cat', '/data/secret')

beforeAll(async () => {
  await compose('build')
}, 600_000)

afterAll(async () => {
  await compose('down', '--volumes', '--rmi', 'local')
  rmSync(copies, { recursive: true, force: true })
}, 60_000)

test('the image is small', async () => {
  const size = Number(await docker('image', 'inspect', '--format', '{{.Size}}', `${project}-pocketorganizer`))
  expect(size / 1e6).toBeLessThan(250)
})

test('starts within 2 seconds and uses little memory', async () => {
  await compose('create')
  const started = Date.now()
  await compose('start')
  await ready()
  expect(Date.now() - started).toBeLessThan(2000)

  const id = await compose('ps', '-q')
  const used = await docker('stats', '--no-stream', '--format', '{{.MemUsage}}', id)
  expect(used).toMatch(/^[\d.]+MiB/)
  expect(Number.parseFloat(used)).toBeLessThan(150)
  expect(await compose('logs')).not.toContain('WARNING')
})

test('runs as an ordinary user, who owns the data', async () => {
  const uid = await compose(
    'exec',
    '-T',
    'pocketorganizer',
    'sh',
    '-c',
    'awk "/^Uid/ {print \\$2, \\$3, \\$4}" /proc/1/status; stat -c %u /data /data/database.db /data/secret',
  )
  expect(uid.split('\n')).toEqual(['1000 1000 1000', '1000', '1000', '1000'])
})

test('stops cleanly, and survives being killed', async () => {
  const before = await secret()
  const asked = Date.now()
  await compose('stop')
  expect(Date.now() - asked).toBeLessThan(5000)
  expect(await docker('inspect', '--format', '{{.State.ExitCode}}', await compose('ps', '-aq'))).toBe('0')

  for (let i = 0; i < 3; i++) {
    await compose('start')
    await ready()
    await compose('kill')
  }
  await compose('start')
  await ready()
  expect(await secret()).toBe(before)
})

test('a backup brings everything back after the container and its volume are gone', async () => {
  const before = await secret()
  const name = /backups\/(\S+)/.exec(await compose('exec', '-T', 'pocketorganizer', 'pocketorganizer', 'backup'))![1]!
  await compose('cp', `pocketorganizer:/data/backups/${name}`, copies)
  expect(readdirSync(join(copies, name)).sort()).toEqual(['database.db', 'files', 'secret'])
  await compose('down', '--volumes')

  // As on another computer, which may already have its own new install, or nothing at all.
  await compose('up', '-d')
  await ready()
  expect(await secret()).not.toBe(before)

  await compose('stop')
  const copy = `${join(copies, name)}:/backup:ro`
  expect(await compose('run', '--rm', '-T', '-v', copy, 'pocketorganizer', 'restore', '/backup')).toContain('Restored')
  await compose('up', '-d')
  await ready()
  expect(await secret()).toBe(before)
})

test('restores into an empty volume', async () => {
  const before = await secret()
  const name = /backups\/(\S+)/.exec(await compose('exec', '-T', 'pocketorganizer', 'pocketorganizer', 'backup'))![1]!
  await compose('cp', `pocketorganizer:/data/backups/${name}`, copies)
  await compose('down', '--volumes')
  await compose('run', '--rm', '-T', '-v', `${join(copies, name)}:/backup:ro`, 'pocketorganizer', 'restore', '/backup')
  await compose('up', '-d')
  await ready()
  expect(await secret()).toBe(before)
})

test('refuses a damaged database, and says why', async () => {
  await compose('stop')
  const damage = 'dd if=/dev/urandom of=/data/database.db bs=4096 seek=1 count=3 conv=notrunc'
  await compose('run', '--rm', '-T', '--entrypoint', 'sh', 'pocketorganizer', '-c', damage)
  await expect(compose('run', '--rm', '-T', 'pocketorganizer')).rejects.toThrow('The database is damaged')
})

test('warns when no volume is attached', async () => {
  const name = `${project}-loose`
  await docker('run', '-d', '--rm', '--name', name, `${project}-pocketorganizer`)
  try {
    await expect.poll(() => docker('logs', name), { timeout: 10_000 }).toContain('ready at')
    expect(await docker('logs', name)).toContain('everything will be lost')
  } finally {
    await docker('rm', '-f', name)
  }
})
