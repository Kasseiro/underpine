/**
 * Starts an installed Underpine the way its icon does, with folders of its own, and tries the main things.
 * Usage: node scripts/check-package.ts <folder it is installed in> [--sandbox]
 */
import { spawn, spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, join, resolve } from 'node:path'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'

const at = resolve(process.argv[2])
const windows = process.platform === 'win32'
const home = mkdtempSync(join(tmpdir(), 'underpine-check-'))
const opened = join(home, 'opened')
const env: Record<string, string> = { ...process.env as Record<string, string>, UNDERPINE_PROJECTS: join(home, 'projects'), UNDERPINE_CONFIG: join(home, 'config'), UNDERPINE_CACHE: join(home, 'cache') }
if (!windows) {
  // Stands in for the browser.
  mkdirSync(join(home, 'bin'))
  writeFileSync(join(home, 'bin/xdg-open'), `#!/bin/sh\necho "$1" >> '${opened}'\n`)
  chmodSync(join(home, 'bin/xdg-open'), 0o755)
  env.PATH = join(home, 'bin') + delimiter + env.PATH
}
const program = join(at, windows ? 'Underpine.exe' : 'node')
const server = join(at, 'app/server')
const start = (...args: string[]) => (windows
  ? spawn(program, [join(server, 'index.js'), ...args], { env, stdio: 'ignore' })
  : spawn(join(at, 'underpine'), args, { env, stdio: 'ignore' }))
const ended = (child: ReturnType<typeof start>) => new Promise<number | null>(done => child.on('exit', done))
const wait = (ms: number) => new Promise(r => setTimeout(r, ms))
const log = () => { try { return readFileSync(join(home, 'cache/underpine.log'), 'utf8') } catch { return '(no log)' } }
function ok(good: unknown, what: string): asserts good {
  console.log(good ? 'ok  ' : 'FAIL', what)
  if (!good) { console.log(log()); process.exit(1) }
}

const running = start(...(windows ? ['--open'] : []))
const file = join(home, 'config/running.json')
for (let i = 0; i < 100 && !existsSync(file); i++) await wait(200)
ok(existsSync(file), 'starts')
await wait(500)
const { port, key, version } = JSON.parse(readFileSync(file, 'utf8')) as { port: number; key: string; version: string }
ok(version, `is version ${version}, on port ${port}`)
const site = `http://127.0.0.1:${port}`
const call = async <T>(method: string, url: string, body?: object, secret = key) => {
  const r = await fetch(site + url, { method, headers: { 'X-Underpine-Key': secret, ...(body && { 'Content-Type': 'application/json' }) }, body: body && JSON.stringify(body) })
  return { status: r.status, data: await r.json() as T }
}
const addresses = () => (existsSync(opened) ? readFileSync(opened, 'utf8').trim().split('\n') : [])
const pass = windows ? (await call<{ pass: string }>('POST', '/api/pass')).data.pass : /#pass=(.+)$/.exec(addresses()[0])?.[1]
ok(pass && pass !== key, 'opens the browser without giving the key away')
ok((await call<{ key: string }>('POST', '/pass', { pass }, '')).data.key === key, 'exchanges the pass for the key')
ok((await call('POST', '/pass', { pass }, '')).status === 401, 'takes a pass only once')
ok((await call('POST', '/api/pass', undefined, 'wrong')).status === 401, 'gives no pass without the key')

const page = await (await fetch(site)).text()
const script = /src="([^"]+\.js)"/.exec(page)![1]
ok((await fetch(site + script)).ok, 'serves the page')
type Status = { sandbox: boolean; claudeCommand: string; tools: Record<string, boolean>; templates: unknown[] }
const status = (await call<Status>('GET', '/api/status')).data
ok(status.templates.length > 5, `has ${status.templates.length} templates`)
if (process.argv.includes('--sandbox')) ok(status.sandbox, 'has a working sandbox')
ok(status.claudeCommand.includes('mcp.js'), status.claudeCommand)

const again = start(...(windows ? ['--open'] : []))
ok(await ended(again) === 0, 'a second start ends by itself')
await wait(300)
ok(windows || addresses().length === 2, 'and opens the one that is running')

ok((await call('POST', '/api/projects', { name: 'Try', template: 'Article' })).status === 200, 'makes a project')
if (status.tools.latexmk) {
  const result = (await call<{ status: string; issues: object[] }>('POST', '/api/projects/Try/compile', { chapter: null })).data
  ok(result.status === 'ok', `compiles: ${result.status} ${JSON.stringify(result.issues).slice(0, 300)}`)
} else console.log('--   TeX Live is not installed, so nothing was compiled')

const claude = new Client({ name: 'check', version: '1' })
await claude.connect(new StdioClientTransport({ command: program, args: [join(server, 'mcp.js')], env }))
const answer = await claude.callTool({ name: (await claude.listTools()).tools.find(t => /list_projects|project/.test(t.name))!.name, arguments: {} })
ok(!answer.isError, `answers Claude Code: ${JSON.stringify(answer.content).slice(0, 120)}`)
await claude.close()

const gone = ended(running)
if (windows) spawnSync(program, [join(server, 'index.js'), '--quit'], { env })
else ok((await call('POST', '/api/quit')).status === 200, 'is asked to quit')
ok(await Promise.race([gone, wait(8000).then(() => 'late')]) === 0, 'quits')
ok(!existsSync(file), 'leaves nothing running')
ok(!log().includes(key), 'keeps the key out of its log')
process.exit(0)
