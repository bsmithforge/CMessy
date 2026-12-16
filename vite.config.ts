// Builds the interface into dist/web. While developing, also runs the server beside it.

import { spawn } from 'node:child_process'
import { join } from 'node:path'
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

export default defineConfig({
  root: web,
  plugins: [react(), tailwindcss(), runServer],
  resolve: { alias: { '@': web } },
  build: {
    outDir: join(import.meta.dirname, 'dist/web'),
    emptyOutDir: true,
    license: true,
    target: 'baseline-widely-available',
  },
  server: { proxy: { '/api/': `http://localhost:${port}` } },
})
