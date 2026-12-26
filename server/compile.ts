import { execFile, spawn, type ChildProcess } from 'node:child_process'
import { createHash } from 'node:crypto'
import { access, constants, copyFile, mkdir, readFile, rename, rm, stat } from 'node:fs/promises'
import { basename, delimiter, join } from 'node:path'
import { promisify } from 'node:util'
import { parseBibLog, parseLog } from '../shared/log.ts'
import type { CompileResult, PdfBox, ProjectConfig, Status } from '../shared/types.ts'
import { folders, HttpError, inside, listFiles } from './files.ts'

const run = promisify(execFile)
const timeLimit = 5 * 60_000
const running = new Map<string, { child: ChildProcess; done: Promise<unknown>; stopped: boolean }>()

/** Build files stay out of the project folder. */
export const buildFolder = (root: string) =>
  join(folders.cache, 'build', `${basename(root)}-${createHash('sha256').update(root).digest('hex').slice(0, 10)}`)
const outputBase = (root: string, main: string) => join(buildFolder(root), basename(main).replace(/\.[^.]+$/, ''))
/** A copy of the last PDF that was made, so a failed or running compile never takes it away. */
export const pdfPath = (root: string, main: string) => outputBase(root, main) + '.shown.pdf'

const onPath = async (tool: string) => {
  for (const folder of (process.env.PATH ?? '').split(delimiter)) {
    if (folder && await access(join(folder, tool), constants.X_OK).then(() => true, () => false)) return true
  }
  return false
}

export async function findTools(): Promise<Status['tools']> {
  const names = ['latexmk', 'pdflatex', 'xelatex', 'lualatex', 'biber', 'synctex'] as const
  const found = await Promise.all(names.map(onPath))
  return Object.fromEntries(names.map((n, i) => [n, found[i]])) as Status['tools']
}

export async function stopCompile(root: string) {
  const job = running.get(root)
  if (!job) return
  job.stopped = true
  // latexmk starts other programs, so the whole group has to go.
  try { process.kill(-job.child.pid!, 'SIGTERM') } catch { /* already finished */ }
  const force = setTimeout(() => { try { process.kill(-job.child.pid!, 'SIGKILL') } catch { /* finished */ } }, 2000)
  await job.done
  clearTimeout(force)
}

export const stopAll = () => Promise.all([...running.keys()].map(stopCompile))

export const pdfVersion = (root: string, main: string) =>
  stat(pdfPath(root, main)).then(s => (s.size ? `${Math.round(s.mtimeMs)}-${s.size}` : null), () => null)

/** Copies the new PDF and its SyncTeX data into view. Returns false when this run made no PDF. */
async function publish(base: string, began: number): Promise<boolean> {
  const made = await stat(base + '.pdf').catch(() => null)
  if (!made?.size) return false
  const shown = await stat(base + '.shown.pdf').catch(() => null)
  if (shown && made.mtimeMs < began) return true // latexmk found nothing to redo
  for (const type of ['.synctex.gz', '.pdf']) {
    const next = `${base}.next${type}`
    await copyFile(base + type, next, constants.COPYFILE_FICLONE).then(() => rename(next, `${base}.shown${type}`), () => rm(`${base}.shown${type}`, { force: true }))
  }
  return true
}

export async function compile(root: string, config: ProjectConfig, trusted: boolean): Promise<CompileResult> {
  if (!config.mainFile) throw new HttpError(400, 'No main file found. Add a .tex file with \\documentclass, or pick one in Settings.')
  await inside(root, config.mainFile)
  if (!await onPath('latexmk')) throw new HttpError(503, 'latexmk was not found. Install TeX Live to compile.')
  await stopCompile(root)

  const out = buildFolder(root)
  await mkdir(out, { recursive: true })
  // \include writes chapter files into matching subfolders, which must already exist.
  for (const f of await listFiles(root)) if (f.kind === 'folder') await mkdir(join(out, f.path), { recursive: true })

  const mode = { pdflatex: '-pdf', xelatex: '-pdfxe', lualatex: '-pdflua' }[config.engine]
  const args = [
    ...(trusted ? ['-shell-escape'] : ['-norc', '-no-shell-escape']),
    mode, '-f', '-interaction=nonstopmode', '-file-line-error', '-synctex=1', `-outdir=${out}`, `./${config.mainFile}`,
  ]
  const began = Date.now()
  const child = spawn('latexmk', args, { cwd: root, detached: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, max_print_line: '10000' } })
  let output = ''
  const collect = (d: Buffer) => { output = (output + d.toString('utf8')).slice(-200_000) }
  child.stdout.on('data', collect)
  child.stderr.on('data', collect)
  const done = new Promise<number | null>(finish => {
    child.on('error', e => { output += e.message; finish(-1) })
    child.on('close', finish)
  })
  const job = { child, done, stopped: false }
  running.set(root, job)
  let timedOut = false
  const timer = setTimeout(() => { timedOut = true; void stopCompile(root) }, timeLimit)
  const code = await done
  clearTimeout(timer)
  if (running.get(root) === job) running.delete(root)

  const base = outputBase(root, config.mainFile)
  const seconds = (Date.now() - began) / 1000
  const fresh = async (path: string) => (await stat(path).catch(() => null)) ? readFile(path, 'latin1').then(t => Buffer.from(t, 'latin1').toString('utf8')) : ''
  const log = await fresh(base + '.log')
  // After a fatal error the PDF from an earlier run is still lying there.
  const fatal = /no output PDF file produced/.test(log)
  const made = !job.stopped && !fatal && await publish(base, began)
  const version = await pdfVersion(root, config.mainFile)
  if (job.stopped) {
    return { status: 'stopped', issues: timedOut ? [{ level: 'error', message: 'Stopped after 5 minutes. Look for an endless loop in the document.' }] : [], log: output, seconds, pdfVersion: version }
  }
  const issues = [...parseLog(log, root), ...parseBibLog(await fresh(base + '.blg'))]
  const errors = issues.some(i => i.level === 'error')
  if (code !== 0 && !errors) issues.unshift({ level: 'error', message: 'The compiler stopped without naming a line. The full log has the details.' })
  return {
    status: code === 0 && !errors ? 'ok' : made ? 'errors' : 'failed',
    issues, log: log ? `${log}\n\n===== latexmk =====\n${output}` : output, seconds, pdfVersion: version,
  }
}

export async function sourceToPdf(root: string, main: string, path: string, line: number): Promise<PdfBox | null> {
  await inside(root, path)
  for (const name of [`${root}/./${path}`, `${root}/${path}`, path]) {
    const { stdout } = await run('synctex', ['view', '-i', `${line}:0:${name}`, '-o', pdfPath(root, main)]).catch(() => ({ stdout: '' }))
    const value = (k: string) => Number(new RegExp(`^${k}:(-?[\\d.]+)`, 'm').exec(stdout)?.[1])
    if (value('Page')) return { page: value('Page'), x: value('h'), y: value('v') - value('H'), width: value('W'), height: value('H') }
  }
  return null
}

export async function pdfToSource(root: string, main: string, page: number, x: number, y: number): Promise<{ path: string; line: number } | null> {
  const { stdout } = await run('synctex', ['edit', '-o', `${page}:${x}:${y}:${pdfPath(root, main)}`]).catch(() => ({ stdout: '' }))
  const input = /^Input:(.+)$/m.exec(stdout)?.[1]
  const line = Number(/^Line:(\d+)/m.exec(stdout)?.[1])
  if (!input || !line) return null
  const path = input.replace(root + '/', '').replace(/^(\.\/)+/, '')
  return path.startsWith('/') ? null : { path, line }
}
