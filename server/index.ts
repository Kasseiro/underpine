import { spawn } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { format } from 'node:util'
import { createApp } from './app.ts'
import { folders, windows } from './files.ts'
import { newKey, newPass } from './key.ts'
import { announce, ask, findRunning, version, withdraw } from './running.ts'

const web = join(import.meta.dirname, '..', 'dist')
const wanted = process.env.UNDERPINE_PORT
const open = process.argv.includes('--open')

/** Shows Underpine in the browser. Other accounts can see the address given to a program, so it holds a pass that works once. */
// “Detached”, because Windows would otherwise close the browser together with this program.
function show(port: number, pass: string) {
  const address = `http://127.0.0.1:${port}/#pass=${pass}`
  const [file, ...args] = windows ? ['rundll32', 'url.dll,FileProtocolHandler', address] : [process.platform === 'darwin' ? 'open' : 'xdg-open', address]
  const browser = spawn(file, args, { detached: true, windowsHide: true, stdio: 'ignore' })
  browser.on('error', e => console.error(`The browser could not be opened: ${e.message}`))
  browser.unref()
}

/** Shows the Underpine that is running already, if there is one. */
async function showRunning(): Promise<boolean> {
  const running = await findRunning()
  const pass = running && await ask<{ pass: string }>(running, 'POST', '/api/pass').catch(() => null)
  if (!pass) return false
  // After an update, the old version may still be running.
  if (version && running.version && running.version !== version) { await quitRunning(); return false }
  show(running.port, pass.pass)
  return true
}

async function quitRunning() {
  const running = await findRunning()
  if (!running) return
  await ask(running, 'POST', '/api/quit').catch(() => {})
  for (let i = 0; i < 100; i++) {
    try { process.kill(running.pid, 0) } catch { return }
    await new Promise(r => setTimeout(r, 100))
  }
}

/** Started from an icon there is no terminal, so messages go to a file. */
function keepLog() {
    const log = join(folders.cache, 'underpine.log')
    mkdirSync(folders.cache, { recursive: true })
    writeFileSync(log, `Underpine ${version}\n`)
    console.log = console.error = (...what: unknown[]) => { try { appendFileSync(log, format(...what) + '\n') } catch { /* nowhere to say it */ } }
    process.on('uncaughtException', e => { console.error(e); process.exit(1) })
}

async function start() {
  if (version && !process.stdout.isTTY) keepLog()
  const key = newKey()
  const quit = () => {
    // Whatever still hangs after this is not worth waiting for.
    setTimeout(() => process.exit(0), 5000).unref()
    void withdraw(key).then(() => app.close()).then(() => process.exit(0))
  }
  const app = await createApp({ key, webFolder: existsSync(join(web, 'index.html')) ? web : undefined, quit })
  const first = Number(wanted ?? 4747)
  let port = first
  for (; ; port++) {
    try {
      await app.listen({ port, host: '127.0.0.1' })
      break
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EADDRINUSE') throw e
      if (open) {
        // Two quick clicks start two of these, and the other one needs a moment.
        for (let i = 0; i < 10; i++) {
          if (await showRunning()) process.exit(0)
          await new Promise(r => setTimeout(r, 200))
        }
        if (!wanted && port < first + 20) continue
      }
      console.error(`Port ${port} is already in use. If that is Underpine, use the link in the terminal where it was started.`)
      console.error('To use another port, set UNDERPINE_PORT.')
      process.exit(1)
    }
  }
  await announce({ port, key, pid: process.pid, version })
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.once(signal, quit)
  if (open) {
    show(port, newPass())
    // The key is for the terminal of the person who started this, not for a file.
    console.log(process.stdout.isTTY ? `Underpine is running and opens in your browser. If it does not, use this link:\n\n  http://127.0.0.1:${port}/#key=${key}\n` : `Running on port ${port}`)
    return
  }
  const shownPort = process.argv.includes('dev') ? 5173 : port
  // Not “localhost”: that can also mean ::1, where another account on this computer could be waiting for the key.
  console.log(`Underpine is running. Open it with this link:\n\n  http://127.0.0.1:${shownPort}/#key=${key}\n`)
  console.log(`Projects are in ${folders.projects}`)
}

if (process.argv.includes('--quit')) await quitRunning()
else if (!open || !await showRunning()) await start()
