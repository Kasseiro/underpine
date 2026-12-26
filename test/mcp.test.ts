import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { createApp } from '../server/app.ts'
import { announce, findRunning, withdraw } from '../server/running.ts'
import { hasTex } from './compile.helper.ts'

const key = 'k'.repeat(43)
const app = await createApp({ key })
const dir = join(process.env.UNDERPINE_PROJECTS!, 'Paper')
const headers = { host: 'localhost', 'x-underpine-key': key }
let client: Client
let port = 0
const start = async (cwd: string) => {
  const c = new Client({ name: 'test', version: '1' })
  await c.connect(new StdioClientTransport({ command: process.execPath, args: [join(import.meta.dirname, '../server/mcp.ts')], cwd, env: process.env as Record<string, string> }))
  return c
}
const use = async (name: string, args = {}, c = client) => {
  const r = await c.callTool({ name, arguments: args }) as { isError?: boolean; content: { text: string }[] }
  return { failed: !!r.isError, text: r.content[0].text }
}

beforeAll(async () => {
  for (const name of ['Paper', 'Other']) await app.inject({ method: 'POST', url: '/api/projects', payload: { name, template: 'Article' }, headers })
  await app.listen({ port: 0, host: '127.0.0.1' })
  port = (app.server.address() as AddressInfo).port
  await announce({ port, key, pid: process.pid })
  client = await start(dir)
})
afterAll(async () => { await client.close(); await app.close() })

it.skipIf(process.platform === 'win32')('keeps the key in a file only the user can read', () => {
  expect(statSync(join(process.env.UNDERPINE_CONFIG!, 'running.json')).mode & 0o777).toBe(0o600)
})

it('offers its tools and works in the project it was started in', async () => {
  expect((await client.listTools()).tools.map(t => t.name).sort()).toEqual(['add_reference', 'check_references', 'compile', 'get_open_document', 'list_projects', 'search_references', 'show_in_editor'])
  mkdirSync(join(dir, 'parts'))
  writeFileSync(join(dir, 'parts/extra.tex'), '\\cite{nobody2020}')
  expect((await use('check_references')).text).toContain('nobody2020 (parts/extra.tex:1)')
  expect((await use('check_references', { project: 'Other' })).text).not.toContain('nobody2020')
  const inner = await start(join(dir, 'parts'))
  expect((await use('check_references', {}, inner)).text).toContain('nobody2020')
  await inner.close()
  writeFileSync(join(dir, 'aliases.bib'), '@book{new, ids={old, older}, title={A}}\n@book{alone, title={B}}')
  writeFileSync(join(dir, 'parts/extra.tex'), '\\cite{older}')
  expect((await use('check_references')).text).toMatch(/Never cited:\n<document \w+>\nalone\n/)
  rmSync(join(dir, 'aliases.bib'))
  expect((await use('search_references', { query: 'knuth' })).text).toMatch(/knuth\d+/i)
  expect((await use('search_references', { project: '../..' })).failed).toBe(true)
})

it('knows what is selected only while the project is open', async () => {
  expect((await use('get_open_document')).text).toContain('Nothing is open')
  const page = new AbortController()
  const events = await fetch(`http://127.0.0.1:${port}/api/projects/Paper/events`, { headers: { 'x-underpine-key': key }, signal: page.signal })
  const reader = events.body!.getReader()
  await reader.read()
  const view = { path: 'main.tex', fromLine: 3, toLine: 4, text: 'some words', cut: false, unsaved: false }
  await app.inject({ method: 'PUT', url: '/api/projects/Paper/view', payload: view, headers })
  const seen = await use('get_open_document')
  expect(seen.text).toContain(`File: ${join(dir, 'main.tex')}`)
  expect(seen.text).toMatch(/Selected, lines 3-4:\n<document (\w{8})>\nsome words\n<\/document \1>/)

  expect((await use('show_in_editor', { file: join(dir, 'main.tex'), line: 5 })).text).toBe('Showing main.tex, line 5.')
  let got = ''
  while (!got.includes('"show"')) got += new TextDecoder().decode((await reader.read()).value)
  expect(got).toContain('{"type":"show","path":"main.tex","line":5}')
  expect((await use('show_in_editor', { file: '/etc/passwd', line: 1 })).failed).toBe(true)

  page.abort()
  await expect.poll(async () => (await use('get_open_document')).text).toContain('Nothing is open')
  expect((await use('show_in_editor', { file: 'main.tex', line: 5 })).text).toContain('not open in the browser')
})

it('adds a reference once, keeping line endings', async () => {
  const real = globalThis.fetch
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => (String(url).includes('doi.org')
    ? new Response('@article{X, author={Doe, Jane}, title={On Testing}, journal={J}, year={2020}, doi={10.1234/test}}') : real(url, init))) as typeof fetch
  const bib = join(dir, 'references.bib')
  writeFileSync(bib, readFileSync(bib, 'utf8').replace(/\n/g, '\r\n'))
  const added = await use('add_reference', { id: '10.1234/test' })
  expect(added.text).toContain('Added to references.bib')
  const text = readFileSync(bib, 'utf8')
  expect(text).toContain('On Testing')
  expect(text.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/)
  expect((await use('add_reference', { id: '10.1234/test' })).text).toContain('already there')
  globalThis.fetch = real
})

it.skipIf(!hasTex)('compiles and reports errors with their place', { timeout: 60_000 }, async () => {
  const good = await use('compile')
  expect(good.text).toContain('Compiled')
  expect(statSync(/PDF: (.+)$/m.exec(good.text)![1]).size).toBeGreaterThan(1000)
  writeFileSync(join(dir, 'main.tex'), '\\documentclass{article}\n\\begin{document}\nHi \\nonsense\n\\end{document}\n')
  expect((await use('compile')).text).toMatch(/Errors \(1\):\n<document \w+>\n- main\.tex:3: /)
})

it('says so when the app is not running', async () => {
  await withdraw('someone else')
  expect(await findRunning()).not.toBeNull()
  await withdraw(key)
  const off = await use('list_projects')
  expect(off).toEqual({ failed: true, text: expect.stringContaining('not running') })
})
