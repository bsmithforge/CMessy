import { QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from '@tanstack/react-router'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './look.css'
import { queries } from './api.ts'
import { catchStrayFiles } from './files/stray.ts'
import { router } from './routes.tsx'
import { Look } from './settings/look.ts'
import { loadText } from './text/index.ts'

// Waits for a theme, so that nobody sees the ordinary look first, but not for ever.
const enough = new Promise(done => setTimeout(done, 3000))
await Promise.all([loadText(), Promise.race([window.themeReady, enough])])
catchStrayFiles()
createRoot(document.getElementById('app')!).render(
  <StrictMode>
    <QueryClientProvider client={queries}>
      <Look />
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
)
