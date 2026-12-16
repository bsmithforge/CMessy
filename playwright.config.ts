// Tests the built app in a real browser. Run "npm run build" first.

import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { defineConfig } from '@playwright/test'

const port = 3918

export default defineConfig({
  testDir: 'test/browser',
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${port}`,
    // BROWSER=chrome uses the Chrome already on your computer instead of Playwright's own.
    channel: process.env.BROWSER || undefined,
  },
  webServer: {
    command: 'node dist/server/main.js',
    url: `http://localhost:${port}/api/v1/health`,
    env: { PORT: String(port), DATA_DIR: mkdtempSync(join(tmpdir(), 'cmessy-browser-')) },
  },
})
