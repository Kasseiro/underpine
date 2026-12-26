import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { createApp } from '../server/app.ts'

export const hasTex = (() => { try { execFileSync('latexmk', ['-v']); return true } catch { return false } })()

export async function project(name: string, template: string) {
  const key = 'k'.repeat(43)
  const app = await createApp({ key })
  const call = (method: 'GET' | 'POST' | 'PUT', url: string, payload?: object) =>
    app.inject({ method, url, payload, headers: { host: 'localhost', cookie: `underpine=${key}` } })
  await call('POST', '/api/projects', { name, template })
  return { app, call, dir: join(process.env.UNDERPINE_PROJECTS!, name), compile: async (chapter: string | null = null) => (await call('POST', `/api/projects/${encodeURIComponent(name)}/compile`, { chapter })).json(), at: `/api/projects/${encodeURIComponent(name)}` }
}
