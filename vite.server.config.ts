// Builds the server into one file, dist/server/main.js, with everything it needs inside.

import { defineConfig } from 'vite'

export default defineConfig({
  publicDir: false,
  build: { ssr: 'src/server/main.ts', outDir: 'dist/server', target: 'node24', license: true },
  ssr: { noExternal: true },
})
