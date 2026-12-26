import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { createApp } from './app.ts'
import { folders } from './files.ts'
import { newKey } from './key.ts'
import { announce, withdraw } from './running.ts'

const web = join(import.meta.dirname, '..', 'dist')
const port = Number(process.env.UNDERPINE_PORT ?? 4747)
const key = newKey()
const app = await createApp({ key, webFolder: existsSync(join(web, 'index.html')) ? web : undefined })

try {
  await app.listen({ port, host: '127.0.0.1' })
} catch (e) {
  if ((e as NodeJS.ErrnoException).code !== 'EADDRINUSE') throw e
  console.error(`Port ${port} is already in use. If that is Underpine, use the link in the terminal where it was started.`)
  console.error('To use another port, set UNDERPINE_PORT.')
  process.exit(1)
}
await announce({ port, key, pid: process.pid })
const shownPort = process.argv.includes('dev') ? 5173 : port
// Not “localhost”: that can also mean ::1, where another account on this computer could be waiting for the key.
console.log(`Underpine is running. Open it with this link:\n\n  http://127.0.0.1:${shownPort}/#key=${key}\n`)
console.log(`Projects are in ${folders.projects}`)
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.once(signal, () => void withdraw(key).then(() => app.close()).then(() => process.exit(0)))
