import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { createApp } from './app.ts'
import { folders } from './files.ts'
import { readKey } from './key.ts'

const web = join(import.meta.dirname, '..', 'dist')
const port = Number(process.env.UNDERPINE_PORT ?? 4747)
const key = await readKey()
// Cookies are shared between ports, so each port gets its own name.
const app = await createApp({ key, cookie: `underpine-${port}`, webFolder: existsSync(join(web, 'index.html')) ? web : undefined })

try {
  await app.listen({ port, host: '127.0.0.1' })
} catch (e) {
  if ((e as NodeJS.ErrnoException).code !== 'EADDRINUSE') throw e
  console.error(`Port ${port} is already in use. Underpine may be running already: http://localhost:${port}`)
  console.error('To use another port, set UNDERPINE_PORT.')
  process.exit(1)
}
const shownPort = process.env.UNDERPINE_DEV ? 5173 : port
console.log(`Underpine is running. Open it with this link:\n\n  http://localhost:${shownPort}/enter?key=${key}\n`)
console.log(`Projects are in ${folders.projects}`)
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.once(signal, () => void app.close().then(() => process.exit(0)))
