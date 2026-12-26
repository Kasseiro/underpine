import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { createApp } from './app.ts'
import { folders } from './files.ts'

const web = join(import.meta.dirname, '..', 'dist')
const port = Number(process.env.UNDERPINE_PORT ?? 4747)
const app = await createApp(existsSync(join(web, 'index.html')) ? web : undefined)

try {
  await app.listen({ port, host: '127.0.0.1' })
} catch (e) {
  if ((e as NodeJS.ErrnoException).code !== 'EADDRINUSE') throw e
  console.error(`Port ${port} is already in use. Underpine may be running already: http://localhost:${port}`)
  console.error('To use another port, set UNDERPINE_PORT.')
  process.exit(1)
}
console.log(`Underpine is running at http://localhost:${port}`)
console.log(`Projects are in ${folders.projects}`)
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => void app.close().then(() => process.exit(0)))
