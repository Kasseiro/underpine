import { randomBytes, timingSafeEqual } from 'node:crypto'
import { chmod, mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { folders } from './files.ts'

/** The secret that keeps other accounts on this computer out. It is kept, so the browser stays signed in. */
export async function readKey(): Promise<string> {
  const file = join(folders.config, 'key')
  const saved = await readFile(file, 'utf8').then(t => t.trim(), () => '')
  if (/^[\w-]{43}$/.test(saved)) { await chmod(file, 0o600); return saved }
  const key = randomBytes(32).toString('base64url')
  await mkdir(folders.config, { recursive: true })
  await writeFile(file, key + '\n', { mode: 0o600 })
  await chmod(file, 0o600)
  return key
}

export function sameKey(a: string, b: string): boolean {
  const [x, y] = [Buffer.from(a), Buffer.from(b)]
  return x.length === y.length && timingSafeEqual(x, y)
}
