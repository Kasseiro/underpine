// Makes the small pictures of the built-in templates: node scripts/previews.ts [name …]
// Needs TeX Live and pdftoppm (poppler-utils).
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { CompileResult, Template } from '../shared/types.ts'

const home = mkdtempSync(join(tmpdir(), 'underpine-previews-'))
for (const part of ['projects', 'config', 'cache']) process.env[`UNDERPINE_${part.toUpperCase()}`] = join(home, part)
const { createApp } = await import('../server/app.ts')

const key = 'k'.repeat(43)
const app = await createApp({ key })
const call = (method: 'GET' | 'POST', url: string, payload?: object) => app.inject({ method, url, payload, headers: { host: 'localhost', 'x-underpine-key': key } })
const pictures = join(import.meta.dirname, '../public/templates')
mkdirSync(pictures, { recursive: true })

const wanted = process.argv.slice(2)
for (const { name } of (await call('GET', '/api/status')).json().templates as Template[]) {
  if (wanted.length && !wanted.includes(name)) continue
  const at = `/api/projects/${encodeURIComponent(name)}`
  await call('POST', '/api/projects', { name, template: name })
  const { status, issues } = (await call('POST', `${at}/compile`, { chapter: null })).json() as CompileResult
  console.log(name, status, issues.map(i => `\n  ${i.level} ${i.file ?? ''}:${i.line ?? ''} ${i.message}`).join(''))
  const pdf = join(home, `${name}.pdf`)
  writeFileSync(pdf, (await call('GET', `${at}/pdf`)).rawPayload)
  execFileSync('pdftoppm', ['-singlefile', '-jpeg', '-jpegopt', 'quality=72,optimize=y', '-scale-to-x', '360', '-scale-to-y', '-1', pdf, join(pictures, name)])
}
await app.close()
rmSync(home, { recursive: true, force: true })
