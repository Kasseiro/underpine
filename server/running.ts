import { readFileSync } from 'node:fs'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { folders } from './files.ts'

/** Tells the MCP server, which is a program of its own, how to reach the running app. */
export interface Running { port: number; key: string; pid: number; version?: string }

/** The version of an installed Underpine. A copy of the code, started with npm, has none. */
export const version = (() => { try { return readFileSync(join(import.meta.dirname, '..', 'version'), 'utf8').trim() } catch { return undefined } })()

const file = () => join(folders.config, 'running.json')

export async function announce(running: Running) {
  await mkdir(folders.config, { recursive: true })
  // A new file each time, so the key never lands in one that others were allowed to read.
  await rm(file(), { force: true })
  await writeFile(file(), JSON.stringify(running), { mode: 0o600, flag: 'wx' })
}

export async function findRunning(): Promise<Running | null> {
  const running: Running | null = await readFile(file(), 'utf8').then(JSON.parse).catch(() => null)
  if (!running) return null
  // After a crash the file stays behind, and by then the port may belong to someone else.
  try { process.kill(running.pid, 0) } catch { return null }
  return running
}

export async function withdraw(key: string) {
  if ((await findRunning())?.key === key) await rm(file(), { force: true })
}

/** Sends a request to the running app. */
export async function ask<T>({ port, key }: Running, method: string, url: string): Promise<T> {
  const response = await fetch(`http://127.0.0.1:${port}${url}`, { method, headers: { 'X-Underpine-Key': key }, signal: AbortSignal.timeout(3000) })
  if (!response.ok) throw new Error(`The request failed (${response.status}).`)
  return await response.json() as T
}
