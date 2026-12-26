import { execFileSync } from 'node:child_process'
import { createApp } from '../server/app.ts'

export const hasTex = (() => { try { execFileSync('latexmk', ['-v']); return true } catch { return false } })()

export async function project(name: string, template: string) {
  const app = await createApp()
  const call = (method: 'GET' | 'POST' | 'PUT', url: string, payload?: object) =>
    app.inject({ method, url, payload, headers: { host: 'localhost' } })
  await call('POST', '/api/projects', { name, template })
  return { app, call, at: `/api/projects/${encodeURIComponent(name)}` }
}
