// Every address the server answers.

import { serveStatic } from '@hono/node-server/serve-static'
import { type Context, Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { secureHeaders } from 'hono/secure-headers'
import { errorCodes, type Problem, Refused } from '../../shared/errors.ts'
import type { Database } from '../data/database.ts'
import { isReachable } from '../data/health.ts'
import { say } from '../problem.ts'

const answer = (c: Context, ...errors: [Problem, ...Problem[]]) => c.json({ errors }, errorCodes[errors[0].code])

export function createApp(db: Database, webFolder: string) {
  const api = new Hono()
    .use(
      bodyLimit({
        maxSize: 1024 * 1024,
        onError: c => answer(c, { code: 'too_large', message: 'The request is larger than 1 MB.' }),
      }),
    )
    .get('/health', async c =>
      (await isReachable(db))
        ? c.json({ status: 'ok' })
        : answer(c, { code: 'not_ready', message: "The database isn't answering." }),
    )

  const app = new Hono()
  app.onError((error, c) => {
    if (error instanceof Refused) return answer(c, ...(error.problems as [Problem]))
    say(`${c.req.method} ${c.req.path} failed: ${error.stack}`)
    return answer(c, { code: 'unexpected', message: 'Something went wrong. The details are in the server log.' })
  })
  app.use(
    secureHeaders({
      contentSecurityPolicy: {
        defaultSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'blob:'],
        objectSrc: ["'none'"],
        baseUri: ["'none'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
      },
      xFrameOptions: 'DENY',
      // Says nothing about other sites on the same domain, which might not use HTTPS.
      strictTransportSecurity: 'max-age=15552000',
    }),
  )
  app.route('/api/v1', api)
  app.all('/api/*', c => answer(c, { code: 'not_found', message: 'There is nothing at this address.' }))

  // The names of built files change with their content, so browsers can keep them.
  const files = (cache: string, path?: string) =>
    serveStatic({
      root: webFolder,
      ...(path ? { path } : {}),
      onFound: (_, c) => {
        c.header('Cache-Control', cache)
      },
    })
  app.get('/assets/*', files('public, max-age=31536000, immutable'), c => c.notFound())
  // Every other address is a screen, which the interface works out for itself.
  app.get('*', files('no-cache'), files('no-cache', 'index.html'))
  return app
}
