import { QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from '@tanstack/react-router'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './look.css'
import { queries } from './api.ts'
import { catchStrayFiles } from './files/stray.ts'
import { router } from './routes.tsx'
import { loadText } from './text/index.ts'

await loadText()
catchStrayFiles()
createRoot(document.getElementById('app')!).render(
  <StrictMode>
    <QueryClientProvider client={queries}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
)
