// Addresses for files.

import type { Context, MiddlewareHandler } from 'hono'
import { Hono } from 'hono'
import { z } from 'zod'
import { mostOfFile } from '../../shared/files.ts'
import { deleteFile, editFile, oneFile, openFile, upload } from '../actions/files.ts'
import type { Tools } from '../tools.ts'
import { readBody, readQuery } from './input.ts'
import type { SignedIn } from './people.ts'

const uploadQuery = z.strictObject({ name: z.string().min(1).max(1000) })
const changeShape = z.strictObject({
  name: z.string().trim().min(1).max(mostOfFile.name, 'can have up to 200 characters').optional(),
  description: z.string().trim().max(mostOfFile.description, 'can have up to 2,000 characters').optional(),
})

/** Nothing inside a file can run or load anything, even when someone opens it by itself. */
export const lockFiles: MiddlewareHandler = async (c, next) => {
  await next()
  c.header(
    'Content-Security-Policy',
    "default-src 'none'; img-src 'self'; media-src 'self'; object-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'",
  )
}

export function fileRoutes(tools: Tools) {
  return new Hono<SignedIn>()
    .post('/files', async c => {
      const { name } = readQuery(c, uploadQuery)
      const size = Number(c.req.header('content-length') ?? Number.NaN)
      const given = { name, size: Number.isNaN(size) ? undefined : size, content: c.req.raw.body }
      return c.json(await upload(tools, c.get('person'), given), 201)
    })
    .get('/files/:id', async c => c.json(await oneFile(tools, c.get('person'), c.req.param('id'))))
    .patch('/files/:id', async c =>
      c.json(await editFile(tools, c.get('person'), c.req.param('id'), await readBody(c, changeShape))),
    )
    .post('/files/:id/delete-for-good', async c => {
      await deleteFile(tools, c.get('person'), c.req.param('id'))
      return c.body(null, 204)
    })
    .get('/files/:id/content', c => sendFile(tools, c))
}

async function sendFile(tools: Tools, c: Context<SignedIn>) {
  const { download } = readQuery(c, z.strictObject({ download: z.string().optional() }))
  const file = await openFile(tools, c.get('person'), c.req.param('id')!)
  const mark = `"${file.hash}"`
  // Asks each time whether this person may still open it, but only sends what the browser doesn't have.
  c.header('Cache-Control', 'private, no-cache')
  c.header('ETag', mark)
  c.header('Accept-Ranges', 'bytes')
  if (c.req.header('if-none-match')?.includes(mark)) return c.body(null, 304)

  const isShown = file.canShow && download === undefined
  // Anything else is never called by its own type, so that no browser tries to open it.
  c.header('Content-Type', file.canShow ? file.type : 'application/octet-stream')
  const plainName = file.name.replace(/[^\x20-\x7e]|["\\%]/g, '_')
  const name = encodeURIComponent(file.name).replace(/['()*]/g, each => `%${each.charCodeAt(0).toString(16)}`)
  const how = isShown ? 'inline' : 'attachment'
  c.header('Content-Disposition', `${how}; filename="${plainName}"; filename*=UTF-8''${name}`)

  const changed = c.req.header('if-range') && c.req.header('if-range') !== mark
  const part = changed ? undefined : partOf(c.req.header('range'), file.size)
  if (part === 'outside') {
    c.header('Content-Range', `bytes */${file.size}`)
    return c.body(null, 416)
  }
  const { from, to } = part ?? { from: 0, to: file.size - 1 }
  c.header('Content-Length', String(to - from + 1))
  if (part) c.header('Content-Range', `bytes ${from}-${to}/${file.size}`)
  const status = part ? 206 : 200
  return c.req.method === 'HEAD' ? c.body(null, status) : c.body(await file.read(part), status)
}

/** Players ask for a part, to start somewhere in the middle. Several at once aren't needed, so all of it is sent. */
export function partOf(header: string | undefined, size: number) {
  const [, first, last] = /^bytes=(\d*)-(\d*)$/.exec(header?.trim() ?? '') ?? []
  if (first === undefined || last === undefined || (!first && !last)) return undefined
  const from = first ? Number(first) : Math.max(0, size - Number(last))
  const to = first && last ? Math.min(Number(last), size - 1) : size - 1
  if (first && last && Number(last) < from) return undefined
  return from >= size || from > to ? ('outside' as const) : { from, to }
}
