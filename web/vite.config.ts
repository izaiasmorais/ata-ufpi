import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { mockApiPlugin } from './mock-api/vitePlugin.ts'

const DEFAULT_API_PROXY = 'https://ata-ufpi--app.us-east.modal.run'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, import.meta.dirname, ['VITE_'])
  const useMockApi = process.env.VITE_MOCK_API === 'true' || env.VITE_MOCK_API === 'true'
  const apiProxy = process.env.VITE_API_PROXY ?? env.VITE_API_PROXY ?? DEFAULT_API_PROXY

  return {
    plugins: [react(), tailwindcss(), ...(useMockApi ? [mockApiPlugin()] : [])],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, './src'),
      },
    },
    server: {
      port: 5050,
      strictPort: true,
      proxy: useMockApi ? undefined : { '/api': { target: apiProxy, changeOrigin: true } },
    },
    preview: {
      port: 5050,
    },
  }
})
