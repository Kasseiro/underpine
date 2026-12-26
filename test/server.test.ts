import { existsSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from '../server/app.ts'
import { clean, identify } from '../server/lookup.ts'

const app = await createApp()
const dir = join(process.env.UNDERPINE_PROJECTS!, 'Paper')
const call = (method: 'GET' | 'POST' | 'PUT', url: string, payload?: object, headers = {}) =>
  app.inject({ method, url, payload, headers: { host: 'localhost:4747', ...headers } })

beforeAll(async () => { expect((await call('POST', '/api/projects', { name: 'Paper', template: 'Article' })).statusCode).toBe(200) })
afterAll(() => app.close())

describe('who may talk to the server', () => {
  it.each([[{ host: 'evil.example' }], [{ origin: 'https://evil.example' }], [{ origin: 'null' }], [{ 'sec-fetch-site': 'cross-site' }], [{ host: 'localhost.evil.example' }]])('refuses %o', async headers => {
    expect((await call('GET', '/api/projects', undefined, headers)).statusCode).toBe(403)
  })
  it('refuses form posts', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/projects', payload: '{"name":"x"}', headers: { host: 'localhost', 'content-type': 'text/plain' } })
    expect(r.statusCode).toBe(415)
  })
})

describe('files', () => {
  it('opens a project', async () => {
    const p = (await call('GET', '/api/projects/Paper')).json()
    expect(p.config).toEqual({ mainFile: 'main.tex', engine: 'pdflatex' })
    expect(Object.keys(p.sources)).toEqual(expect.arrayContaining(['main.tex', 'references.bib']))
  })
  it('keeps paths inside the project', async () => {
    symlinkSync('/etc', join(dir, 'out'))
    for (const path of ['../x.tex', '/etc/x', 'a/../../x', '.underpine/x', 'out/x.tex', '']) {
      expect((await call('POST', '/api/projects/Paper/files', { path, kind: 'file' })).statusCode, path).toBe(400)
    }
    expect((await call('GET', '/api/projects/Paper/raw?path=out/passwd')).statusCode).toBe(400)
    expect((await call('GET', '/api/projects/..%2F..')).statusCode).toBe(400)
  })
  it('does not overwrite a file another program changed', async () => {
    await call('POST', '/api/projects/Paper/files', { path: 'a/n.tex', kind: 'file' })
    const { version } = (await call('GET', '/api/projects/Paper')).json().sources['a/n.tex']
    const save = (content: string, base: string) => call('PUT', '/api/projects/Paper/source', { path: 'a/n.tex', content, base })
    const next = (await save('one', version)).json().version
    writeFileSync(join(dir, 'a/n.tex'), 'theirs')
    expect((await save('two', next)).statusCode).toBe(409)
    expect(readFileSync(join(dir, 'a/n.tex'), 'utf8')).toBe('theirs')
  })
  it('will not open text it would damage', async () => {
    writeFileSync(join(dir, 'latin.tex'), Buffer.from([0x61, 0xe4, 0x62]))
    expect((await call('GET', '/api/projects/Paper')).json().sources['latin.tex']).toBeUndefined()
  })
  it('moves deleted files to the trash and never replaces a file', async () => {
    await call('POST', '/api/projects/Paper/files', { path: 'b.tex', kind: 'file' })
    expect((await call('POST', '/api/projects/Paper/files', { path: 'b.tex', kind: 'file' })).statusCode).toBe(409)
    expect((await call('POST', '/api/projects/Paper/move', { from: 'b.tex', to: 'main.tex' })).statusCode).toBe(409)
    expect((await call('POST', '/api/projects/Paper/trash', { path: 'b.tex' })).statusCode).toBe(200)
    expect(existsSync(join(dir, 'b.tex'))).toBe(false)
    expect(readdirSync(join(dir, '.underpine/trash'), { recursive: true }).some(f => String(f).endsWith('b.tex'))).toBe(true)
  })
})

it('recognises identifiers', () => {
  expect(identify('https://doi.org/10.1093/comjnl/27.2.97')).toEqual({ kind: 'doi', value: '10.1093/comjnl/27.2.97' })
  expect(identify('https://arxiv.org/pdf/1706.03762v7')).toEqual({ kind: 'arxiv', value: '1706.03762' })
  expect(identify('10.48550/arXiv.1706.03762')).toEqual({ kind: 'arxiv', value: '1706.03762' })
  expect(identify('hep-th/9901001')).toEqual({ kind: 'arxiv', value: 'hep-th/9901001' })
  expect(identify('978-0-201-13447-0')?.kind).toBeUndefined()
  expect(identify('978-0-201-13448-3')).toEqual({ kind: 'isbn', value: '9780201134483' })
  expect(identify('hello')).toBeNull()
})
it('makes registry data safe for LaTeX', () => {
  expect(clean({ type: 'a', key: 'k', fields: { title: 'A &amp; <i>B</i> 5% \\& C', url: 'https://x.y/a%20b' } }).fields)
    .toEqual({ title: 'A \\& B 5\\% \\& C', url: 'https://x.y/a%20b' })
})
