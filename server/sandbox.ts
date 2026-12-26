/**
 * Runs TeX for projects the user has not marked as trusted.
 *
 * TeX's own limits are not enough: helpers such as latexmk and Biber have had ways to start other
 * programs from inside a document. With bubblewrap (Linux), a document sees the system read-only,
 * an empty home folder, no network, and can write only to its build folder.
 */
import { execFile, type ChildProcess } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { access, constants, mkdir, readdir, realpath } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { promisify } from 'node:util'
import { folders, windows } from './files.ts'

const run = promisify(execFile)
// Windows would otherwise look for programs in the current folder first, which can be a project.
if (windows) process.env.NoDefaultCurrentDirectoryInExePath = '1'

export async function findProgram(name: string): Promise<string | null> {
  if (windows) name += '.exe'
  for (const folder of (process.env.PATH ?? '').split(delimiter)) {
    if (folder && await access(join(folder, name), constants.X_OK).then(() => true, () => false)) return join(folder, name)
  }
  return null
}

/** TeX Live adds itself to the path in ways that a program started from an icon, or before it was installed, does not see. */
export async function findTeX() {
  if (await findProgram('latexmk')) return
  for (const base of windows ? ['C:\\texlive'] : ['/usr/local/texlive', join(homedir(), 'texlive')]) {
    const years = (await readdir(base).catch(() => [])).filter(name => /^\d{4}$/.test(name)).sort().reverse()
    for (const year of years) for (const kind of await readdir(join(base, year, 'bin')).catch(() => [])) {
      const folder = join(base, year, 'bin', kind)
      if (!await access(join(folder, windows ? 'latexmk.exe' : 'latexmk'), constants.X_OK).then(() => true, () => false)) continue
      process.env.PATH = [process.env.PATH, folder].filter(Boolean).join(delimiter)
      return
    }
  }
}

const isolate = ['--unshare-all', '--die-with-parent', '--new-session', '--ro-bind', '/', '/', '--dev', '/dev', '--proc', '/proc']
let probe: Promise<boolean> | undefined
/** Some systems have bubblewrap but do not let ordinary users run it, so try it once. */
export const sandboxWorks = () => (probe ??= run('bwrap', [...isolate, 'true']).then(() => true, () => false))

/** Some builds of Biber unpack themselves on first use. This is done here, away from any document. */
const biberFolder = join(folders.cache, 'biber')
let biber: Promise<string> | undefined
const biberVersion = () => (biber ??= mkdir(biberFolder, { recursive: true })
  .then(() => run('biber', ['--version'], { env: { ...process.env, PAR_GLOBAL_TMPDIR: biberFolder }, windowsHide: true })).then(r => r.stdout, () => ''))

/** Older versions of Biber run Perl code found in a document. 2.24 is known not to. */
export async function biberIsSafe(): Promise<boolean> {
  const [, major, minor] = /version: (\d+)\.(\d+)/.exec(await biberVersion()) ?? []
  return Number(major) > 2 || (Number(major) === 2 && Number(minor) >= 24)
}

let trees: Promise<string[]> | undefined
/** Where TeX and the user's fonts live, for when that is inside a folder the sandbox hides. */
const readable = () => (trees ??= (async () => {
  const names = ['TEXMFROOT', 'TEXMFDIST', 'TEXMFLOCAL', 'TEXMFSYSVAR', 'TEXMFSYSCONFIG', 'TEXMFHOME', 'TEXMFCONFIG']
  const found = await Promise.all(names.map(n => run('kpsewhich', [`-var-value=${n}`], { windowsHide: true }).then(r => r.stdout.trim(), () => '')))
  const latexmk = await findProgram('latexmk')
  const home = homedir()
  const paths = [...found, latexmk && join(await realpath(latexmk), '..'), latexmk && join(latexmk, '..'),
    ...['.fonts', '.local/share/fonts', '.config/fontconfig', '.cache/fontconfig'].map(p => join(home, p)), '/run/current-system']
  return [...new Set(paths.filter((p): p is string => !!p && p.startsWith('/') && existsSync(p)))]
    // Never the whole home folder, whatever TeX is configured to say.
    .filter(p => p !== '/' && !home.startsWith(p))
})())

/** Windows programs do not start without some of these. */
const keptOnWindows = /^(SYSTEM(ROOT|DRIVE)|WINDIR|COMSPEC|NODEFAULTCURRENTDIRECTORYINEXEPATH|TEMP|TMP|USERPROFILE|(LOCAL)?APPDATA|PROGRAM(DATA|FILES.*)|PROCESSOR_ARCHITE\w+)$/i
const kept = /^(PATH|HOME|USER|LANG|LANGUAGE|LC_\w+|TZ|TEX\w*|BIBINPUTS|BSTINPUTS|MF\w*|SOURCE_DATE_EPOCH|FORCE_SOURCE_DATE)$/i

/** Memory and file size limits for a short job on data from a document. */
export const limits = async () => (await findProgram('prlimit') ? ['prlimit', '--as=2000000000', '--fsize=200000000', '--'] : [])

export interface Command { file: string; args: string[]; env: NodeJS.ProcessEnv }
/**
 * Ends a program that was started with `detached`, and all it has started. bwrap starts a second one of
 * itself, which is the sandbox. While that is not ready it does not notice when the first one goes, and
 * would wait forever or carry on alone.
 */
export function killAll(child: ChildProcess, signal: 'SIGTERM' | 'SIGKILL' = 'SIGKILL') {
  if (windows) return void execFile('taskkill', ['/pid', String(child.pid), '/t', '/f'], { windowsHide: true }, () => {})
  const inner = child.spawnfile === 'bwrap' ? childrenOf(child.pid!) : []
  for (const [pid, how] of [[-child.pid!, signal], ...inner.map(pid => [pid, 'SIGKILL'])] as [number, NodeJS.Signals][]) {
    try { process.kill(pid, how) } catch { /* already finished */ }
  }
}
function childrenOf(pid: number): number[] {
  try { return readFileSync(`/proc/${pid}/task/${pid}/children`, 'utf8').split(' ').filter(Boolean).map(Number) } catch { return [] }
}

export interface Access { root: string; cache: string; writable: string[]; readonly?: string[] }

/** Prepares a command for an untrusted project. Everything it may touch has to be listed. */
export async function confined(command: string[], { root, cache, writable, readonly = [] }: Access, extra: NodeJS.ProcessEnv = {}): Promise<Command> {
  // TeX may write to its font cache, so no two projects share one.
  await Promise.all([mkdir(cache, { recursive: true }), biberVersion()])
  const env: NodeJS.ProcessEnv = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => kept.test(k) || (windows && keptOnWindows.test(k)))), ...(windows && { PATHEXT: '.COM;.EXE;.BAT;.CMD' }), ...extra, TEXMFVAR: cache, PAR_GLOBAL_TMPDIR: biberFolder, max_print_line: '10000' }
  // A document that never stops writing should not fill the disk.
  const limited = await findProgram('prlimit') ? ['prlimit', '--fsize=1000000000', '--', ...command] : command
  if (!await sandboxWorks()) return { file: limited[0], args: limited.slice(1), env }
  const bind = (kind: string, paths: string[]) => paths.flatMap(p => [kind, p, p])
  const hidden = [...new Set([homedir(), '/home', '/root', '/tmp', '/var/tmp', '/run', tmpdir(), folders.config])].filter(existsSync)
  return {
    file: 'bwrap',
    args: [
      ...isolate, ...hidden.sort((a, b) => a.length - b.length).flatMap(p => ['--tmpfs', p]), '--dir', homedir(),
      ...bind('--ro-bind', [...await readable(), biberFolder, root, ...readonly]), ...bind('--bind', [cache, ...writable]),
      '--chdir', root, '--', ...limited,
    ],
    env,
  }
}
