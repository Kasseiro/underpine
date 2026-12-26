import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

/** The Emacs keys are set up by calls that the package marks as free of effects, so a build would leave them out. */
const keepEmacsKeys = {
  name: 'keep-emacs-keys',
  transform: (code: string, id: string) => (id.includes('codemirror-emacs') ? code.replaceAll('/*@__PURE__*/EmacsHandler.', 'EmacsHandler.') : undefined),
}

export default defineConfig({
  plugins: [react(), keepEmacsKeys],
  server: { host: '127.0.0.1', port: 5173, proxy: { '/api': 'http://127.0.0.1:4747' } },
  build: { chunkSizeWarningLimit: 1500 },
  test: { setupFiles: ['./test/setup.ts'], include: ['test/*.test.ts'] },
})
