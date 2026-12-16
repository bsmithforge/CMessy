import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { lazy, StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './look.css'
import { Start } from './screens/start.tsx'
import { loadText } from './text/index.ts'

const Parts =
  import.meta.env.DEV && location.pathname === '/parts' ? lazy(() => import('./screens/parts.tsx')) : undefined

await loadText()
createRoot(document.getElementById('app')!).render(
  <StrictMode>
    <QueryClientProvider client={new QueryClient()}>{Parts ? <Parts /> : <Start />}</QueryClientProvider>
  </StrictMode>,
)
