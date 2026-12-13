import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter } from 'react-router'
import { AppRoot } from '@/app/AppRoot.tsx'
import { createAppQueryClient } from '@/app/queryClient.ts'
import { routes } from '@/app/routes.tsx'
import { registerSessionExpiry } from '@/session/currentUser.ts'
import { applyTheme } from '@/theme/theme.ts'
import './index.css'

const rootElement = document.getElementById('root')

if (!rootElement) {
  throw new Error('Root element #root not found in index.html')
}

applyTheme()
const queryClient = createAppQueryClient()
const router = createBrowserRouter(routes)
registerSessionExpiry(router, queryClient)

createRoot(rootElement).render(
  <StrictMode>
    <AppRoot router={router} queryClient={queryClient} />
  </StrictMode>,
)
