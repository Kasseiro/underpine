import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react()],
  server: { host: '127.0.0.1', port: 5173, proxy: { '/api': 'http://127.0.0.1:4747', '/enter': 'http://127.0.0.1:4747' } },
  build: { chunkSizeWarningLimit: 1500 },
  test: { setupFiles: ['./test/setup.ts'], include: ['test/*.test.ts'] },
})
