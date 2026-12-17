// Builds the interface into dist/web. While developing, also runs the server beside it.

import { spawn } from 'node:child_process'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { brotliCompressSync, gzipSync } from 'node:zlib'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

const port = process.env.PORT || '3000'
const web = join(import.meta.dirname, 'src/web')

const runServer: Plugin = {
  name: 'run-server',
  apply: (_, { command, isPreview }) => command === 'serve' && !isPreview && !process.env.VITEST,
  configureServer(vite) {
    const server = spawn(process.execPath, ['--watch', 'src/server/main.ts'], {
      cwd: import.meta.dirname,
      stdio: 'inherit',
      env: { ...process.env, PORT: port },
    })
    vite.httpServer?.once('close', () => server.kill())
    process.once('exit', () => server.kill())
  },
}

/** Compresses everything once, as well as it can be, so that the server never has to. */
const compress: Plugin = {
  name: 'compress',
  apply: 'build',
  writeBundle({ dir }) {
    for (const name of readdirSync(dir!, { recursive: true, encoding: 'utf8' })) {
      if (!/\.(js|css|html|svg)$/.test(name)) continue
      const content = readFileSync(join(dir!, name))
      writeFileSync(join(dir!, `${name}.br`), brotliCompressSync(content))
      // Browsers only take the other one over HTTPS.
      writeFileSync(join(dir!, `${name}.gz`), gzipSync(content, { level: 9 }))
    }
  },
}

export default defineConfig({
  root: web,
  plugins: [react(), tailwindcss(), runServer, compress],
  resolve: { alias: { '@': web } },
  build: {
    outDir: join(import.meta.dirname, 'dist/web'),
    emptyOutDir: true,
    license: true,
    target: 'baseline-widely-available',
  },
  server: { proxy: { '/api/': `http://localhost:${port}`, '/themes/': `http://localhost:${port}` } },
})
