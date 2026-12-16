// Sending files the way a browser does, for tests that need them.

import type { Hono } from 'hono'
import type { FileInfo } from '../../src/shared/files.ts'
import type { Browser } from './browser.ts'

/** Sends bytes, the way a browser does when someone adds a file. */
export async function send(
  { app }: { app: Hono },
  who: Browser,
  method: string,
  path: string,
  body?: BodyInit | null,
  headers: Record<string, string> = {},
) {
  const cookie = [...who.cookies].map(([name, value]) => `${name}=${value}`).join('; ')
  return app.request(
    `/api/v1${path}`,
    { method, headers: { cookie, ...headers }, ...(body === undefined ? {} : { body, duplex: 'half' }) } as RequestInit,
    { incoming: { socket: { remoteAddress: '10.0.0.1' } } },
  )
}

export const asJson = async (answer: Response) => {
  const text = await answer.text()
  return text ? JSON.parse(text) : undefined
}

/** Adds a file, and says what is wrong if that is refused. */
export async function upload(world: { app: Hono }, who: Browser, name: string, data: Buffer | string) {
  const answer = await send(world, who, 'POST', `/files?name=${encodeURIComponent(name)}`, data as BodyInit)
  const json = await asJson(answer)
  if (answer.status !== 201) throw new Error(`Not added: ${answer.status} ${JSON.stringify(json)}`)
  return json as FileInfo
}
