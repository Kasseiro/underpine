/**
 * Precompiled preambles. Loading packages takes most of the time in a short document, and TeX can
 * save its state after the preamble in a format file and start from there.
 *
 * Not every preamble survives this: settings made with \pdfinfo are lost, for example. So a format
 * is only used after a trial in the background has produced the same PDF, object for object, and
 * the same side files as a normal run. Until then, and after any change to the preamble or to a
 * file it reads, documents compile the normal way.
 */
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cp, mkdir, readFile, readdir, realpath, rename, rm, stat, writeFile } from 'node:fs/promises'
import { constants, setPriority } from 'node:os'
import { delimiter, join, resolve, sep } from 'node:path'
import { comparePdfs } from './comparePdfs.ts'
import { windows } from './files.ts'
import { confined, findProgram, killAll } from './sandbox.ts'

type Stamp = [path: string, stamp: string]
interface Verdict { key: string; good: boolean; inputs: Stamp[] }

const folderOf = (out: string) => join(out, 'preamble')
const verdictFile = (out: string) => join(folderOf(out), 'verdict.json')
const stampOf = (path: string) => stat(path).then(s => `${s.size}:${s.mtimeMs}:${s.ino}`, () => 'missing')
const stampAll = (paths: string[]) => Promise.all(paths.map(async (p): Promise<Stamp> => [p, await stampOf(p)]))
const unchanged = async (inputs: Stamp[]) => (await stampAll(inputs.map(([p]) => p))).every(([, s], i) => s === inputs[i][1])

async function keyOf(root: string, main: string): Promise<string | null> {
  const text = await readFile(join(root, main), 'latin1')
  const end = text.search(/^[^%\n]*\\begin\s*\{document\}/m)
  if (end < 0) return null
  const program = await findProgram('pdflatex')
  const engine = program ? await realpath(program) : ''
  // The date is part of the key because a preamble can store it.
  return createHash('sha256').update(['1', root, main, new Date().toDateString(), engine, await stampOf(engine), text.slice(0, end)].join('\0')).digest('hex').slice(0, 24)
}

const readVerdict = (out: string): Promise<Verdict | null> => readFile(verdictFile(out), 'utf8').then(JSON.parse).catch(() => null)

/** What to add to a compile so that it starts from the saved preamble, or null to run normally. */
export async function fastStart(root: string, main: string, out: string): Promise<{ format: string; folder: string; env: { TEXFORMATS: string } } | null> {
  const [key, verdict] = await Promise.all([keyOf(root, main), readVerdict(out)])
  if (!key || !verdict?.good || verdict.key !== key || !await unchanged(verdict.inputs)) return null
  return { format: `up-${key}`, folder: folderOf(out), env: { TEXFORMATS: `${folderOf(out)}${delimiter}${process.env.TEXFORMATS ?? ''}` } }
}

const trials = new Map<string, Promise<void>>()
let stopping = new AbortController()
export function stopTrials() {
  stopping.abort()
  stopping = new AbortController()
  return Promise.all(trials.values())
}

async function tex(root: string, folder: string, signal: AbortSignal, args: string[], env: Record<string, string> = {}): Promise<number | null> {
  // Lowest priority: the reader's own compiles come first.
  const command = await confined([...(windows ? [] : ['nice', '-n', '19']), 'pdflatex', '-interaction=nonstopmode', '-no-shell-escape', ...args], { root, cache: join(folder, '..', 'texmf-var'), writable: [folder] }, env)
  if (signal.aborted) return -1
  return new Promise(done => {
    const child = spawn(command.file, command.args, { cwd: root, stdio: 'ignore', env: command.env, detached: !windows, windowsHide: true })
    const end = () => killAll(child)
    const timer = setTimeout(end, 60_000)
    signal.addEventListener('abort', end, { once: true })
    if (windows && child.pid) try { setPriority(child.pid, constants.priority.PRIORITY_LOW) } catch { /* already finished */ }
    child.on('error', () => done(-1))
    child.on('close', code => {
      clearTimeout(timer)
      signal.removeEventListener('abort', end)
      done(code)
    })
  })
}

const inputsOf = async (fls: string, root: string, out: string) =>
  [...new Set([...(await readFile(fls, 'utf8')).matchAll(/^INPUT (.+)$/gm)].map(m => resolve(root, m[1])))].filter(p => !p.startsWith(out + sep))

const ignored = /\.(log|fls|pdf|synctex\.gz|fdb_latexmk)$/
/** Everything a run wrote besides the PDF and logs, such as index and contents files. */
async function sideFiles(folder: string): Promise<string> {
  const names = (await readdir(folder, { recursive: true, withFileTypes: true })).filter(f => f.isFile() && !ignored.test(f.name)).map(f => join(f.parentPath, f.name)).sort()
  return (await Promise.all(names.map(async n => `${n.slice(folder.length)}:${createHash('sha256').update(await readFile(n)).digest('hex')}`))).join('\n')
}

async function attempt(root: string, main: string, job: string, out: string, passSeconds: number, signal: AbortSignal) {
  const folder = folderOf(out)
  const key = await keyOf(root, main)
  if (!key) return
  const verdict = await readVerdict(out)
  if (verdict?.key === key && await unchanged(verdict.inputs)) return
  await rm(folder, { recursive: true, force: true })
  await mkdir(join(folder, 'build'), { recursive: true })

  const began = Date.now()
  const built = await tex(root, folder, signal, ['-ini', '-recorder', `-jobname=${job}`, `-output-directory=${join(folder, 'build')}`, '&pdflatex', 'mylatexformat.ltx', `./${main}`])
  if (signal.aborted) return
  const buildSeconds = (Date.now() - began) / 1000
  // The main file is covered by the key, which holds its preamble; the rest of it may change freely.
  const inputs = await stampAll((await inputsOf(join(folder, 'build', `${job}.fls`), root, out).catch(() => [])).filter(p => p !== join(root, main)))
  const decide = async (good: boolean) => {
    await writeFile(verdictFile(out) + '.new', JSON.stringify({ key, good, inputs } satisfies Verdict))
    await rename(verdictFile(out) + '.new', verdictFile(out))
  }
  // In a long document the preamble hardly matters, and a trial would take long.
  if (built !== 0 || !inputs.length || buildSeconds < passSeconds * 0.04 || passSeconds > 20) return decide(false)
  await rename(join(folder, 'build', `${job}.fmt`), join(folder, `up-${key}.fmt`))

  const env = { SOURCE_DATE_EPOCH: String(Math.floor(Date.now() / 1000)), FORCE_SOURCE_DATE: '1' }
  const trial = async (name: string, extra: string[], more = {}) => {
    const to = join(folder, name)
    await cp(join(out, 'tex'), to, { recursive: true, filter: from => !/\.(pdf|synctex\.gz)$/.test(from) })
    const code = await tex(root, folder, signal, [...extra, '-recorder', '-file-line-error', '-synctex=1', `-output-directory=${to}`, `./${main}`], { ...env, ...more })
    return { code, to }
  }
  const [normal, fast] = await Promise.all([trial('normal', []), trial('fast', [`-fmt=up-${key}`], { TEXFORMATS: `${folder}${delimiter}${process.env.TEXFORMATS ?? ''}` })])
  if (signal.aborted) return
  const used = await stampAll(await inputsOf(join(normal.to, `${job}.fls`), root, out))
  const pdfOf = ({ to }: { to: string }) => join(to, `${job}.pdf`)
  const same = normal.code === 0 && fast.code === 0
    && await sideFiles(normal.to) === await sideFiles(fast.to) && await comparePdfs(pdfOf(normal), pdfOf(fast))
  await Promise.all([rm(normal.to, { recursive: true, force: true }), rm(fast.to, { recursive: true, force: true }), rm(join(folder, 'build'), { recursive: true, force: true })])
  // Someone may have edited the document during the trial. Then a difference proves nothing; try again next time.
  if (!same && used.some(([, s]) => Number(s.split(':')[1]) >= began)) return
  await decide(same)
}

/** Tries out a saved preamble in the background after a normal compile has succeeded. */
export function tryPreamble(root: string, main: string, job: string, out: string, passSeconds: number) {
  if (trials.has(out)) return
  const trial = attempt(root, main, job, out, passSeconds, stopping.signal).catch(e => console.error('Preparing the preamble failed:', e)).finally(() => trials.delete(out))
  trials.set(out, trial)
}
/** For tests. */
export const trialsDone = () => Promise.all(trials.values())
