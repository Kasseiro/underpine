import { execFile, spawn, type ChildProcess } from 'node:child_process'
import { createHash } from 'node:crypto'
import { EventEmitter } from 'node:events'
import { constants, cp, lstat, mkdir, open, readFile, readdir, rm, stat, utimes, writeFile } from 'node:fs/promises'
import { basename, dirname, join, sep } from 'node:path'
import { promisify } from 'node:util'
import { parseBibLog, parseLog } from '../shared/log.ts'
import { isTextFile, type CompileResult, type FileEntry, type Issue, type PdfBox, type ProjectConfig, type Status } from '../shared/types.ts'
import { folders, HttpError, inside, inTurn, listFiles, readConfig, replace, windows } from './files.ts'
import { fastStart, stopTrials, tryPreamble } from './preamble.ts'
import { biberIsSafe, confined, findProgram, findTeX, limits, sandboxWorks } from './sandbox.ts'

const run = promisify(execFile)
const timeLimit = 5 * 60_000
interface Job { child: ChildProcess; done: Promise<unknown>; stopped: boolean; inPass: boolean; passBegan: number; endAfterPass: boolean }
const running = new Map<string, Job>()
/** The way TeX writes a path, on Windows as well. */
const forTeX = (path: string) => path.replaceAll(sep, '/')
/** Counts compile and stop requests per project, so that only the latest one goes on. */
const latest = new Map<string, number>()
/** How long the last whole pass took, and which projects had a pass cut short since. */
const passTime = new Map<string, number>()
const cutShort = new Set<string>()
const supersede = (root: string) => { const n = (latest.get(root) ?? 0) + 1; latest.set(root, n); return n }

/**
 * Build files stay out of the project. Each main file has its own folder, named by a hash because
 * latexmk passes the name through a shell. Only `tex` inside it can be written by a document.
 */
export const buildFolder = (root: string, main: string) =>
  join(folders.cache, 'build', createHash('sha256').update(`${root}\0${main}`).digest('hex').slice(0, 24))
const jobName = (main: string) => basename(main).replace(/\.[^.]+$/, '')
/** A new project may take the name of one that was deleted, and must not show its PDF. */
export async function forget(root: string) {
  const { mainFile } = await readConfig(root)
  await rm(buildFolder(root, mainFile), { recursive: true, force: true, maxRetries: 5 })
}

/** A copy of the last PDF that was made, so a failed or running compile never takes it away. */
export const pdfPath = (root: string, main: string) => join(buildFolder(root, main), 'shown', 'document.pdf')

/** Tells, by project folder, what each pass of TeX gave as soon as it has finished. */
export const passDone = new EventEmitter<Record<string, [version: string | null, errors?: Issue[]]>>()

export async function findTools(): Promise<Status['tools']> {
  await findTeX()
  const names = ['latexmk', 'pdflatex', 'xelatex', 'lualatex', 'biber', 'synctex'] as const
  const found = await Promise.all(names.map(findProgram))
  return Object.fromEntries(names.map((n, i) => [n, !!found[i]])) as Status['tools']
}

export async function stopCompile(root: string) {
  supersede(root)
  await stopRunning(root)
}

/** Ends a compile at the next point where TeX is between passes and its files are whole. */
export function stopAfterPass(root: string) {
  supersede(root)
  const job = running.get(root)
  if (!job) return
  job.endAfterPass = true
  // Early in a long pass it is quicker to start again with the new text. Only once, or steady typing would never show anything.
  const usual = passTime.get(root) ?? 0
  const early = usual > 2000 && Date.now() - job.passBegan < usual * 0.4 && !cutShort.has(root)
  if (early) cutShort.add(root)
  if (!job.inPass || early) void stopRunning(root)
}

async function stopRunning(root: string) {
  const job = running.get(root)
  if (!job) return
  job.stopped = true
  // latexmk starts other programs, so the whole group has to go.
  const end = (signal: 'SIGTERM' | 'SIGKILL') => {
    if (windows) execFile('taskkill', ['/pid', String(job.child.pid), '/t', '/f'], { windowsHide: true }, () => {})
    else try { process.kill(-job.child.pid!, signal) } catch { /* already finished */ }
  }
  end('SIGTERM')
  const force = setTimeout(end, 2000, 'SIGKILL')
  await job.done
  clearTimeout(force)
}

export const stopAll = () => Promise.all([stopTrials(), ...[...running.keys()].map(stopCompile)])

const chapterFile = (shown: string) => join(dirname(shown), 'chapter')
/** Whether the PDF in view shows only one chapter of the document. */
export const pdfIsChapter = (root: string, main: string) => readFile(chapterFile(pdfPath(root, main)), 'utf8').then(Boolean, () => false)

export const pdfVersion = (root: string, main: string) =>
  stat(pdfPath(root, main)).then(s => (s.size ? `${Math.round(s.mtimeMs)}-${s.size}` : null), () => null)

const regular = (path: string) => lstat(path).then(s => (s.isFile() && s.size ? s : null), () => null)
/** Opens a file made by a document. A link could lead anywhere, so it is not followed. */
const openMade = (path: string) => open(path, constants.O_RDONLY | constants.O_NOFOLLOW)

async function copyMade(from: string, to: string) {
  const file = await openMade(from)
  try {
    if (!(await file.stat()).isFile()) throw new Error('Not an ordinary file')
    await writeFile(to, file.createReadStream({ autoClose: false }))
  } finally { await file.close() }
}

/** Puts a new PDF and its SyncTeX data in view. */
async function publish(from: string, shown: string, began: number, chapter: string | null): Promise<'new' | 'same' | 'none'> {
  const made = await regular(from + '.pdf')
  if (!made) return 'none'
  const old = await regular(shown)
  // Either latexmk found nothing to redo, or this pass is in view already.
  if (old && (made.mtimeMs < began || Math.abs(old.mtimeMs - made.mtimeMs) < 2)) return 'same'
  await mkdir(dirname(shown), { recursive: true })
  const next = join(dirname(shown), 'next.pdf')
  await copyMade(from + '.pdf', next)
  // The next pass may have started writing while we copied.
  const file = await open(next)
  const tail = Buffer.alloc(32)
  await file.read(tail, 0, 32, Math.max(0, (await file.stat()).size - 32))
  await file.close()
  if (!tail.includes('%%EOF')) { await rm(next, { force: true }); return 'none' }
  await utimes(next, made.atime, made.mtime)
  const synctex = shown.replace(/pdf$/, 'synctex.gz')
  if (await regular(from + '.synctex.gz')) await copyMade(from + '.synctex.gz', next + '.gz').then(() => replace(next + '.gz', synctex))
  else await rm(synctex, { force: true })
  await writeFile(chapterFile(shown), chapter ?? '')
  await replace(next, shown)
  return 'new'
}

/** Reads a log, leaving out the middle of an enormous one. */
async function readLog(path: string): Promise<string> {
  const info = await regular(path)
  if (!info) return ''
  const part = 3_000_000
  const file = await openMade(path).catch(() => null)
  if (!file) return ''
  try {
    if (info.size <= part * 2) return await file.readFile('utf8')
    const [head, tail] = [Buffer.alloc(part), Buffer.alloc(part)]
    await file.read(head, 0, part, 0)
    await file.read(tail, 0, part, info.size - part)
    return `${head}\n[…]\n${tail}`
  } finally { await file.close() }
}

type BiberUse = 'yes' | 'local' | 'no'
/**
 * latexmk hands file names chosen by the document to a shell. These replacements start its helpers
 * directly instead, and names that mean something to a shell are not looked up. Without a sandbox, Biber is also left out where it could run code from the
 * document, or fetch an address and so send away what the document has read.
 */
const helpers = (biber: BiberUse) => [
  'sub direct { return system { $_[0] } @_; }',
  'sub no_biber { print "Underpine: Biber was not started.\\n"; return 1; }',
  `sub local_biber {
    open(my $file, "<", $_[-1]) or return no_biber();
    local $/; my $text = <$file>; close($file);
    $text =~ s/xmlns:bcf="https:\\/\\/sourceforge\\.net\\/projects\\/biblatex"//;
    return no_biber() if $text =~ /:\\/\\/|&#|<!DOCTYPE|<!ENTITY|\\0|encoding="(?!utf-8")/i;
    return direct(@_);
  }`,
  'my $look_up = \\&kpsewhich; no warnings "redefine"; *kpsewhich = sub { my @safe = grep { !/[`"\$\\\\|&<>%^;\\n]/ } @_; return @safe ? $look_up->(@safe) : (); };',
  '$makeindex = "internal direct makeindex %O -o %D %S";',
  '$bibtex = "internal direct bibtex %O %B";',
  { yes: '$biber = "internal direct biber %O %S";', local: '$biber = "internal local_biber biber %O %S";', no: '$biber = "internal no_biber";' }[biber],
].join(' ')

/** There is no sandbox for Windows and macOS. */
const sandboxAdvice = process.platform === 'linux' ? 'Install the bubblewrap package, or t' : 'T'

/** Whether the main folder holds anything Windows would run. The first two bytes give a program away under any name. */
async function hasPrograms(root: string) {
  for (const item of await readdir(root, { withFileTypes: true })) {
    if (item.isDirectory()) continue
    if (/\.(exe|com|bat|cmd|vbs|vbe|js|jse|wsf|wsh|msc)$/i.test(item.name)) return true
    if (isTextFile(item.name)) continue
    const file = await open(join(root, item.name)).catch(() => null)
    if (!file) continue
    const start = Buffer.alloc(2)
    try { await file.read(start, 0, 2, 0) } finally { await file.close() }
    if (start.toString('latin1') === 'MZ') return true
  }
  return false
}

export interface CompileOptions { trusted: boolean; chapter?: string | null }

export async function compile(root: string, config: ProjectConfig, options: CompileOptions): Promise<CompileResult> {
  // First of all, so that a stop during the checks below counts.
  const ticket = supersede(root)
  if (!config.mainFile) throw new HttpError(400, 'No main file found. Add a .tex file with \\documentclass, or pick one in Settings.')
  await inside(root, config.mainFile)
  if (/[`$"\\%~&;|<>\0-\x1f]/.test(config.mainFile)) throw new HttpError(400, 'The name of the main file has characters that TeX cannot handle. Rename it using letters, digits, spaces, dots, dashes or underscores.')
  if (!await findProgram('latexmk')) throw new HttpError(503, 'latexmk was not found. Install TeX Live to compile.')
  // Windows looks for programs in the current folder first, so a project could bring its own “pdflatex”.
  if (windows && !options.trusted && await hasPrograms(root)) {
    throw new HttpError(400, 'This project has programs in its main folder, which Windows could start by mistake. Remove them, or trust this project in Settings.')
  }
  // TeX trusts a saved format completely, and would take one from the project over its own.
  if (!options.trusted && !await sandboxWorks() && (await readdir(root)).some(name => /\.fmt$/i.test(name))) {
    throw new HttpError(400, `This project has a TeX format of its own (a .fmt file), which needs the sandbox. ${sandboxAdvice}rust this project in Settings.`)
  }
  // Lua in a document can write to any file, at least in the LuaTeX of 2023.
  if (config.engine === 'lualatex' && !options.trusted && !await sandboxWorks()) {
    throw new HttpError(400, `LuaLaTeX lets a document change your files, so it needs the sandbox. ${sandboxAdvice}rust this project in Settings.`)
  }
  await stopRunning(root)
  return inTurn(`compile:${root}`, () => compileNow(root, config, options, () => latest.get(root) === ticket))
}

async function compileNow(root: string, config: ProjectConfig, options: CompileOptions, wanted: () => boolean): Promise<CompileResult> {
  const began = Date.now()
  const stopped = async (): Promise<CompileResult> => ({ status: 'stopped', issues: [], log: '', seconds: 0, pdfVersion: await pdfVersion(root, config.mainFile) })
  if (!wanted()) return stopped()
  const out = buildFolder(root, config.mainFile)
  const files = await listFiles(root)
  await mkdir(join(out, 'tex'), { recursive: true })
  // \include writes chapter files into matching subfolders, which must already exist.
  for (const f of files) {
    if (f.kind !== 'folder') continue
    const at = join(out, 'tex', f.path)
    const there = await lstat(at).catch(() => null)
    if (there?.isDirectory()) continue
    if (there) await rm(at)
    await mkdir(at)
  }

  // The name ends up on a command line, so anything unusual means compiling the whole document.
  const chapter = options.chapter && /^[\w][\w./-]*$/.test(options.chapter) ? options.chapter : null
  const canBeFast = config.engine === 'pdflatex' && !options.trusted && !chapter
  const fast = canBeFast ? await fastStart(root, config.mainFile, out).catch(() => null) : null
  if (!wanted()) return stopped()
  const first = await runLatexmk(root, config, options.trusted, out, files, chapter, fast, wanted)
  // Errors are always confirmed by a normal run, so a saved preamble can never cause one.
  const result = fast && first.status !== 'ok' && first.status !== 'stopped' && wanted() ? await runLatexmk(root, config, options.trusted, out, files, chapter, null, wanted) : first
  if (canBeFast && !fast && result.status === 'ok' && result.passSeconds) tryPreamble(root, config.mainFile, jobName(config.mainFile), out, result.passSeconds)
  const { passSeconds: _, ...rest } = result
  return { ...rest, seconds: (Date.now() - began) / 1000 }
}

async function runLatexmk(root: string, config: ProjectConfig, trusted: boolean, out: string, files: FileEntry[], chapter: string | null, fast: Awaited<ReturnType<typeof fastStart>>, wanted: () => boolean): Promise<CompileResult & { passSeconds: number }> {
  // latexmk only looks at files. When the way of compiling changes, it has to be told to start over.
  const mode = [config.engine, trusted, chapter ?? ''].join('|') + (fast ? '|fast' : '')
  const modeFile = join(out, 'mode')
  const before = await readFile(modeFile, 'utf8').catch(() => '')
  await writeFile(modeFile, mode)

  const tex = join(out, 'tex')
  const base = join(tex, jobName(config.mainFile))
  // Neither does it mind when a file is gone that the last run still read.
  const present = new Set(files.map(f => f.path))
  const read = [...(await readLog(base + '.fls')).matchAll(/^INPUT (?:\.\/)?(?!\/|\w:)(.+?)\r?$/gm)]
  // Hidden files are not in the list.
  const gone = !trusted && read.some(([, path]) => !present.has(path) && !/(^|\/)(\.|node_modules\/)/.test(path))
  const startOver = gone || (before && before !== mode && `${before}|fast` !== mode)
  const biber: BiberUse = trusted || await sandboxWorks() ? 'yes' : await biberIsSafe() ? 'local' : 'no'
  const engine = { pdflatex: '-pdf', xelatex: '-pdfxe', lualatex: '-pdflua' }[config.engine]
  const helperFile = join(out, 'helpers.pl')
  await writeFile(helperFile, helpers(biber))
  const args = [
    ...(trusted ? ['-shell-escape'] : ['-norc', '-no-shell-escape', '-r', helperFile]),
    engine, '-f', '-interaction=nonstopmode', '-file-line-error', '-synctex=1', `-outdir=${tex}`,
    ...(startOver ? ['-g'] : []),
    ...(chapter ? [`-usepretex=\\includeonly{${chapter}}`] : []),
    ...(fast ? [`-pdflatex=pdflatex -fmt=${fast.format} %O %S`] : []),
    `./${config.mainFile}`,
  ]
  // A pass that is cut off leaves half-written files, and references need whole ones.
  const whole = join(out, 'whole')
  await rm(whole, { recursive: true, force: true })
  let size = 0
  const kept = await cp(tex, whole, { recursive: true, filter: async from => {
    if (/\.(pdf|synctex\.gz)$/.test(from)) return false
    size += (await lstat(from)).size
    // A document can make files that look enormous and take no space until they are copied.
    if (size > 200_000_000 || !wanted()) throw new Error('Not worth copying')
    return true
  } }).then(() => true, () => false)
  if (!kept) await rm(whole, { recursive: true, force: true })
  const shown = pdfPath(root, config.mainFile)
  const command = trusted
    ? { file: 'latexmk', args, env: { ...process.env, max_print_line: '10000' } }
    : await confined(['latexmk', ...args], { root, cache: join(out, 'texmf-var'), writable: [tex], readonly: [helperFile, ...(fast ? [fast.folder] : [])] }, fast?.env)
  // A stop that came until here has found nothing to end. From here to `running.set` nothing waits.
  if (!wanted()) {
    await writeFile(modeFile, before)
    return { status: 'stopped', issues: [], log: '', seconds: 0, passSeconds: 0, pdfVersion: await pdfVersion(root, config.mainFile) }
  }
  const began = Date.now()
  const problems = (log: string) => parseLog(log, forTeX(root), files.filter(f => f.kind === 'file').map(f => f.path))
  const child = spawn(command.file, command.args, { cwd: root, detached: !windows, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: command.env })
  let output = ''
  const job: Job = { child, done: Promise.resolve(), stopped: false, inPass: true, passBegan: began, endAfterPass: false }
  let passSeconds = 0
  let publishing: Promise<unknown> = Promise.resolve()
  const collect = (d: Buffer) => {
    const text = d.toString('utf8')
    const seam = output.slice(-30) + text
    if (/Run number \d+ of rule '(pdf|xe|lua)latex/.test(output.slice(-60) + text)) { job.inPass = true; job.passBegan = Date.now() }
    output = (output + text).slice(-200_000)
    // TeX prints this last, once the PDF of a pass is complete.
    if (/Transcript written on/.test(seam) && !/Transcript written on/.test(seam.slice(0, 30))) {
      passSeconds ||= (Date.now() - began) / 1000
      job.inPass = false
      passTime.set(root, Date.now() - job.passBegan)
      cutShort.delete(root)
      publishing = publishing.then(async () => {
        const made = await publish(base, shown, began, chapter)
        // The next pass may have started on a new log already. An error from a saved preamble is confirmed first.
        const log = fast ? '' : await readLog(base + '.log')
        const errors = /^(Output written on|No pages of output)|Fatal error occurred, no output/m.test(log) ? problems(log).filter(i => i.level === 'error') : undefined
        if (made === 'new' || errors?.length) passDone.emit(root, await pdfVersion(root, config.mainFile), errors)
      }).catch(() => {})
      // The next pass has only just started and has not opened its files yet.
      if (job.endAfterPass) void stopRunning(root)
    }
  }
  child.stdout.on('data', collect)
  child.stderr.on('data', collect)
  const done = new Promise<number | null>(finish => {
    child.on('error', e => { output += e.message; finish(-1) })
    child.on('close', finish)
  })
  job.done = done
  running.set(root, job)
  let timedOut = false
  const timer = setTimeout(() => { timedOut = true; void stopRunning(root) }, timeLimit)
  const code = await done
  clearTimeout(timer)
  if (running.get(root) === job) running.delete(root)
  await publishing

  const seconds = (Date.now() - began) / 1000
  if (job.stopped) {
    if (job.inPass) {
      await rm(tex, { recursive: true, force: true, maxRetries: 5 })
      if (kept) await replace(whole, tex)
      await writeFile(modeFile, before)
    }
    return { status: 'stopped', issues: timedOut ? [{ level: 'error', message: 'Stopped after 5 minutes. Look for an endless loop in the document.' }] : [], log: output, seconds, passSeconds, pdfVersion: await pdfVersion(root, config.mainFile) }
  }
  const log = await readLog(base + '.log')
  // After a fatal error the PDF from an earlier run is still lying there.
  const made = !/Fatal error occurred, no output/.test(log) && await publish(base, shown, began, chapter) !== 'none'
  const issues = problems(log)
  // The bibliography log stays behind when a document stops having one.
  if (/\.bbl\b/.test(log)) issues.push(...parseBibLog(await readLog(base + '.blg')))
  if (biber !== 'yes' && output.includes('Underpine: Biber was not started.')) {
    issues.push({ level: 'error', message: biber === 'local'
      ? `The bibliography was left out because it uses a web address, which could send your files away. ${sandboxAdvice}rust this project in Settings.`
      : `The bibliography was left out because this version of Biber can run code from a document. ${sandboxAdvice}rust this project in Settings.` })
  }
  // These engines take EPS for something else and leave the picture out without a word.
  if (config.engine !== 'xelatex' && !trusted && files.some(f => /\.eps$/i.test(f.path))) {
    for (const eps of new Set((await readLog(base + '.fls')).match(/^INPUT .+\.eps$/gim))) {
      issues.push({ level: 'warning', message: `${basename(eps)} is missing or wrong in the PDF, because LaTeX cannot read EPS. Add it with the button in the Files panel, which makes a PDF of it.` })
    }
  }
  const errors = issues.some(i => i.level === 'error')
  if (code !== 0 && !errors) issues.unshift({ level: 'error', message: 'The compiler stopped without naming a line. The full log has the details.' })
  return {
    status: code === 0 && !errors ? 'ok' : made ? 'errors' : 'failed',
    issues, log: log ? `${log}\n\n===== latexmk =====\n${output}` : output, seconds, passSeconds, pdfVersion: await pdfVersion(root, config.mainFile),
  }
}

/** Asks SyncTeX. Its data comes from the document, so it is read in the sandbox and within limits. */
async function askSyncTeX(root: string, main: string, args: string[]): Promise<string> {
  const { file, args: all, env } = await confined([...await limits(), 'synctex', ...args], { root, cache: join(buildFolder(root, main), 'texmf-var'), writable: [], readonly: [dirname(pdfPath(root, main))] })
  return run(file, all, { env, encoding: 'buffer', windowsHide: true, timeout: 10_000, killSignal: 'SIGKILL' }).then(r => decode(r.stdout), () => '')
}

export async function sourceToPdf(root: string, main: string, path: string, line: number): Promise<PdfBox | null> {
  await inside(root, path)
  for (const name of [`${forTeX(root)}/./${path}`, `${forTeX(root)}/${path}`, path]) {
    const stdout = await askSyncTeX(root, main, ['view', '-i', `${line}:0:${name}`, '-o', pdfPath(root, main)])
    const value = (k: string) => Number(new RegExp(`^${k}:(-?[\\d.]+)`, 'm').exec(stdout)?.[1])
    if (value('Page')) return { page: value('Page'), x: value('h'), y: value('v') - value('H'), width: value('W'), height: value('H') }
  }
  return null
}

/** Windows programs may answer in the older character set of the system instead of UTF-8. */
function decode(bytes: Buffer): string {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes) } catch { return new TextDecoder('windows-1252').decode(bytes) }
}

export async function pdfToSource(root: string, main: string, page: number, x: number, y: number): Promise<{ path: string; line: number } | null> {
  const stdout = await askSyncTeX(root, main, ['edit', '-o', `${page}:${x}:${y}:${pdfPath(root, main)}`])
  const input = /^Input:(.+?)\r?$/m.exec(stdout)?.[1]
  const line = Number(/^Line:(\d+)/m.exec(stdout)?.[1])
  if (!input || !line) return null
  const path = forTeX(input).replace(forTeX(root) + '/', '').replace(/^(\.\/)+/, '')
  return /^(\/|\w:)/.test(path) ? null : { path, line }
}
