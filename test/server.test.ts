import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from '../server/app.ts'
import { claudeFiles, listFiles } from '../server/files.ts'
import { clean, identify } from '../server/lookup.ts'

const key = 'k'.repeat(43)
const app = await createApp({ key })
const dir = join(process.env.UNDERPINE_PROJECTS!, 'Paper')
const call = (method: 'GET' | 'POST' | 'PUT' | 'PATCH', url: string, payload?: object, headers = {}) =>
  app.inject({ method, url, payload, headers: { host: 'localhost:4747', 'x-underpine-key': key, ...headers } })
const openPaper = async (known = {}) => (await call('POST', '/api/projects/Paper/open', { known })).json()

beforeAll(async () => { expect((await call('POST', '/api/projects', { name: 'Paper', template: 'Article' })).statusCode).toBe(200) })
afterAll(() => app.close())

it('names the files of a project that Claude Code would follow', async () => {
  const at = join(process.env.UNDERPINE_TEST_HOME!, 'claude')
  mkdirSync(join(at, '.git/hooks'), { recursive: true })
  mkdirSync(join(at, 'sub'))
  for (const [name, text] of [['CLAUDE.md', ''], ['sub/CLAUDE.md', ''], ['.git/hooks/pre-commit.sample', ''], ['.git/config', '[core]\n\tbare = false\n\tfsmonitor = true\n']]) writeFileSync(join(at, name), text)
  const named = async () => claudeFiles(at, await listFiles(at))
  expect(await named()).toEqual(['CLAUDE.md', 'sub/CLAUDE.md'])
  writeFileSync(join(at, '.git/config'), '[core]\n\tfsmonitor = ./run\n')
  writeFileSync(join(at, '.git/hooks/pre-commit'), '')
  expect(await named()).toEqual(['CLAUDE.md', 'sub/CLAUDE.md', '.git/config', '.git/hooks'])
})

describe('who may talk to the server', () => {
  it.each([[{ host: 'evil.example' }], [{ origin: 'https://evil.example' }], [{ origin: 'null' }], [{ origin: 'http://localhost:3000' }], [{ 'sec-fetch-site': 'cross-site' }], [{ host: 'localhost.evil.example' }]])('refuses %o', async headers => {
    expect((await call('GET', '/api/projects', undefined, headers)).statusCode).toBe(403)
  })
  it('needs the key, however the address is written', async () => {
    for (const url of ['/api/projects', '/%61pi/projects', '/ap%69/projects', '//localhost/api/projects', 'http://localhost:4747/api/projects', '/api/projects/']) {
      for (const wrong of ['', 'wrong', key + 'k']) {
        const r = await call('GET', url, undefined, { 'x-underpine-key': wrong })
        expect([401, 404], `${url} ${wrong}`).toContain(r.statusCode)
      }
    }
    expect((await call('GET', '/%61pi/projects')).statusCode).toBe(200)
  })
  it('gives a pass for the key, which works once', async () => {
    expect((await call('POST', '/api/pass', undefined, { 'x-underpine-key': 'wrong' })).statusCode).toBe(401)
    const { pass } = (await call('POST', '/api/pass')).json()
    const use = (headers = {}) => call('POST', '/pass', { pass }, { 'x-underpine-key': '', ...headers })
    expect((await use({ origin: 'https://evil.example' })).statusCode).toBe(403)
    expect((await use()).json()).toEqual({ key })
    expect((await use()).statusCode).toBe(401)
  })
  it('lets the page load nothing from elsewhere, and pictures nothing at all', async () => {
    expect((await call('GET', '/api/projects')).headers['content-security-policy']).toContain("script-src 'self' 'wasm-unsafe-eval';")
    expect((await call('GET', '/api/projects/Paper/raw?path=main.tex')).headers['content-security-policy']).toMatch(/^sandbox;/)
  })
  it('refuses form posts', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/projects', payload: '{"name":"x"}', headers: { host: 'localhost', 'x-underpine-key': key, 'content-type': 'text/plain' } })
    expect(r.statusCode).toBe(415)
  })
})

describe('files', () => {
  it('opens a project', async () => {
    const p = await openPaper()
    expect(p.config).toEqual({ mainFile: 'main.tex', engine: 'pdflatex' })
    expect(Object.keys(p.sources)).toEqual(expect.arrayContaining(['main.tex', 'references.bib']))
    expect(p.claude.files).toEqual([])
  })
  it('keeps paths inside the project', async () => {
    symlinkSync(process.env.UNDERPINE_TEST_HOME!, join(dir, 'out'))
    for (const path of ['../x.tex', '/etc/x', 'a/../../x', '.underpine/x', 'out/x.tex', '']) {
      expect((await call('POST', '/api/projects/Paper/files', { path, kind: 'file' })).statusCode, path).toBe(400)
    }
    expect((await call('GET', '/api/projects/Paper/raw?path=out/passwd')).statusCode).toBe(400)
    expect((await call('POST', '/api/projects/..%2F../open', { known: {} })).statusCode).toBe(400)
  })
  it('does not overwrite a file another program changed', async () => {
    await call('POST', '/api/projects/Paper/files', { path: 'a/n.tex', kind: 'file' })
    const { version } = (await openPaper()).sources['a/n.tex']
    const save = (content: string, base: string) => call('PUT', '/api/projects/Paper/source', { path: 'a/n.tex', content, base })
    const next = (await save('one', version)).json().version
    writeFileSync(join(dir, 'a/n.tex'), 'theirs')
    expect((await save('two', next)).statusCode).toBe(409)
    expect(readFileSync(join(dir, 'a/n.tex'), 'utf8')).toBe('theirs')
  })
  it('will not open text it would damage', async () => {
    writeFileSync(join(dir, 'latin.tex'), Buffer.from([0x61, 0xe4, 0x62]))
    expect((await openPaper()).sources['latin.tex']).toBeUndefined()
  })
  it('lets only one of two simultaneous changes win', async () => {
    for (const path of ['c1.tex', 'c2.tex']) await call('POST', '/api/projects/Paper/files', { path, kind: 'file' })
    const base = (await openPaper()).sources['c1.tex'].version
    const saves = await Promise.all(['one', 'two'].map(content => call('PUT', '/api/projects/Paper/source', { path: 'c1.tex', content, base })))
    expect(saves.map(r => r.statusCode).sort()).toEqual([200, 409])
    const moves = await Promise.all(['c1.tex', 'c2.tex'].map(from => call('POST', '/api/projects/Paper/move', { from, to: 'c3.tex' })))
    expect(moves.map(r => r.statusCode).sort()).toEqual([200, 409])
  })
  it('sends only what changed', async () => {
    const all = await openPaper()
    const known = Object.fromEntries(Object.entries<{ version: string }>(all.sources).map(([p, s]) => [p, s.version]))
    writeFileSync(join(dir, 'references.bib'), '% new')
    const next = await openPaper(known)
    expect(Object.keys(next.sources)).toEqual(['references.bib'])
    expect(next.unchanged).toContain('main.tex')
  })
  it('does not follow links in its own folder and survives a damaged config', async () => {
    const other = join(process.env.UNDERPINE_TEST_HOME!, 'other')
    mkdirSync(other)
    await call('POST', '/api/projects', { name: 'Linked', template: 'Blank' })
    const linked = join(process.env.UNDERPINE_PROJECTS!, 'Linked')
    symlinkSync(other, join(linked, '.underpine'))
    expect((await call('PUT', '/api/projects/Linked/config', { mainFile: 'main.tex', engine: 'xelatex' })).statusCode).toBe(400)
    expect((await call('POST', '/api/projects/Linked/trash', { path: 'main.tex' })).statusCode).toBe(400)
    expect(readdirSync(other)).toEqual([])
    unlinkSync(join(linked, '.underpine'))
    mkdirSync(join(linked, '.underpine'))
    writeFileSync(join(linked, '.underpine/project.json'), '<<<<<<< HEAD')
    expect((await call('POST', '/api/projects/Linked/open', { known: {} })).json().config).toEqual({ mainFile: 'main.tex', engine: 'pdflatex' })
  })
  it('does not pass trust on to another folder with the same name', async () => {
    const make = () => call('POST', '/api/projects', { name: 'Trusted', template: 'Blank' })
    const trusted = async () => (await call('POST', '/api/projects/Trusted/open', { known: {} })).json().trusted
    await make()
    await call('PUT', '/api/projects/Trusted/trust', { trusted: true })
    expect(await trusted()).toBe(true)
    const at = join(process.env.UNDERPINE_PROJECTS!, 'Trusted')
    renameSync(at, at + ' old')
    await make()
    expect(await trusted()).toBe(false)
  })
  it('merges settings and ignores unknown ones', async () => {
    await Promise.all([call('PATCH', '/api/settings', { fontSize: 18 }), call('PATCH', '/api/settings', { lineHeight: 1.9, trusted: ['x'] })])
    const now = (await call('GET', '/api/settings')).json()
    expect(now).toMatchObject({ fontSize: 18, lineHeight: 1.9 })
    expect(now.trusted).toBeUndefined()
  })
  it('remembers that the tour has been seen', async () => {
    expect((await call('GET', '/api/settings')).json().tourSeen).toBe(false)
    await call('PATCH', '/api/settings', { tourSeen: true })
    await call('PATCH', '/api/settings', { fontSize: 14 })
    expect((await call('GET', '/api/settings')).json().tourSeen).toBe(true)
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
it('refuses active code and broken braces from a registry', () => {
  for (const title of ['\\immediate\\write18{id}', 'A {<b }> c', '\\input{x}', '^^5cinput x', '\\InputIfFileExists{|id}{}{}', '\\@@input|id', 'x\\']) expect(() => clean({ type: 'a', key: 'k', fields: { title } }), title).toThrow()
  expect(clean({ type: 'a', key: 'k', fields: { title: 'The $\\alpha$ of G{\\"o}del', pages: '1–2' } }).fields).toEqual({ title: 'The $\\alpha$ of G{\\"o}del', pages: '1--2' })
  const began = Date.now()
  clean({ type: 'a', key: 'k', fields: { title: '<a'.repeat(80_000) } })
  expect(Date.now() - began).toBeLessThan(500)
})
