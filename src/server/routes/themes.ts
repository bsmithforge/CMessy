// The files of themes. Anyone may have them, because the sign-in page uses them too.

import { Hono } from 'hono'
import { notFound } from '../access.ts'
import type { Tools } from '../tools.ts'

export const themeFiles = ({ themes }: Tools) =>
  new Hono().get('/:key/:path{.+}', async c => {
    const file = await themes.open(c.req.param('key'), c.req.param('path'))
    if (!file) throw notFound()
    // Whoever makes a theme sees each change at once, and others still don't load it again.
    c.header('Cache-Control', 'no-cache')
    c.header('ETag', file.mark)
    if (c.req.header('if-none-match')?.includes(file.mark)) return c.body(null, 304)
    c.header('Content-Type', file.type)
    return c.body(file.content)
  })
