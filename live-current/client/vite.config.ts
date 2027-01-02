import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Local API origin: the bun server default is 8788, but another local
// service may hold that port — set OFFICE_API to point the dev proxy
// at the actual local server (e.g. OFFICE_API=http://127.0.0.1:9000).
const api = process.env.OFFICE_API || 'http://127.0.0.1:8788'
const ws = api.replace(/^http/, 'ws')

export default defineConfig({
  root: __dirname,
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 5174,
    proxy: {
      '/actions': {
        target: api,
        changeOrigin: true,
        ws: true,
      },
      '/ws': {
        target: ws,
        ws: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: true,
    // Default code splitting is good enough
    chunkSizeWarningLimit: 1000,
  },
  optimizeDeps: {
    include: ['three'],
  },
})
