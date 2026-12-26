import { createHash, randomUUID } from 'node:crypto'
import { constants } from 'node:fs'
import { copyFile, lstat, mkdir, readFile, readdir, realpath, rename, rm, stat, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'
import { defaultSettings, isTextFile, type FileEntry, type ProjectConfig, type ProjectInfo, type Settings, type Source, type Template } from '../shared/types.ts'

export const windows = process.platform === 'win32'

export class HttpError extends Error {
  statusCode: number
  constructor(statusCode: number, message: string) {
    super(message)
    this.statusCode = statusCode
  }
}

export const folders = {
  projects: process.env.UNDERPINE_PROJECTS ?? join(homedir(), 'Underpine'),
  config: process.env.UNDERPINE_CONFIG ?? join(process.env.XDG_CONFIG_HOME ?? join(homedir(), '.config'), 'underpine'),
  cache: process.env.UNDERPINE_CACHE ?? join(process.env.XDG_CACHE_HOME ?? join(homedir(), '.cache'), 'underpine'),
  builtinTemplates: join(import.meta.dirname, '..', 'templates'),
}

const maxTextSize = 4 * 1024 * 1024
export const versionOf = (content: string | Buffer) => createHash('sha256').update(content).digest('hex').slice(0, 16)
const missing = (e: unknown) => (e as NodeJS.ErrnoException).code === 'ENOENT'

/** Windows refuses to replace a file while another program, such as a virus scanner, has it open. */
export async function replace(from: string, to: string) {
  for (let tries = 0; ; tries++) {
    try { return await rename(from, to) } catch (e) {
      if (!windows || tries === 10 || !['EPERM', 'EACCES', 'EBUSY'].includes((e as NodeJS.ErrnoException).code!)) throw e
      await new Promise(r => setTimeout(r, 50))
    }
  }
}

async function writeAtomically(path: string, content: string | Buffer) {
  const mode = await stat(path).then(s => s.mode & 0o777, () => 0o644)
  const temporary = join(dirname(path), `.${basename(path)}.${randomUUID().slice(0, 8)}.tmp`)
  try {
    await writeFile(temporary, content, { mode })
    await replace(temporary, path)
  } catch (e) {
    await rm(temporary, { force: true })
    throw e
  }
}

/** Names that Windows keeps for itself, or reads as something other than a file. */
const reserved = (name: string) => windows && /[<>:"|?*]|[. ]$|^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name)

function checkName(name: string) {
  if (reserved(name)) throw new HttpError(400, `Windows does not allow the name “${name}”.`)
  if (!name || name !== name.trim() || name.startsWith('.') || /[/\\\0-\x1f]/.test(name) || name.length > 120) {
    throw new HttpError(400, 'Names cannot be empty, start with a dot, or contain slashes.')
  }
}

export async function projectRoot(name: string): Promise<string> {
  checkName(name)
  try {
    const root = await realpath(join(folders.projects, name))
    if ((await stat(root)).isDirectory()) return root
  } catch (e) {
    if (!missing(e)) throw e
  }
  throw new HttpError(404, `There is no project called “${name}”.`)
}

/** Resolves a path inside a project and refuses anything that leads out of it. */
export async function inside(root: string, path: string): Promise<string> {
  const parts = path.split('/')
  if (parts.some(p => !p || p.startsWith('.') || /[\\\0-\x1f]/.test(p))) throw new HttpError(400, `“${path}” is not a valid path.`)
  const bad = parts.find(reserved)
  if (bad) throw new HttpError(400, `Windows does not allow the name “${bad}”.`)
  const full = resolve(root, path)
  let existing = full
  for (;;) {
    try {
      await lstat(existing)
      break
    } catch (e) {
      if (!missing(e)) throw e
      existing = dirname(existing)
    }
  }
  const real = await realpath(existing).catch(() => { throw new HttpError(400, `“${path}” is a broken link.`) })
  if (real !== root && !real.startsWith(root + sep)) throw new HttpError(400, `“${path}” leads outside the project.`)
  return full
}

export async function listFiles(root: string): Promise<FileEntry[]> {
  const found: FileEntry[] = []
  const walk = async (folder: string) => {
    for (const item of await readdir(folder, { withFileTypes: true })) {
      if (item.name.startsWith('.') || item.name === 'node_modules') continue
      const full = join(folder, item.name)
      const path = relative(root, full).split(sep).join('/')
      if (item.isDirectory()) {
        found.push({ path, kind: 'folder' })
        await walk(full)
      } else if (item.isFile() || (item.isSymbolicLink() && await stat(full).then(s => s.isFile(), () => false))) {
        found.push({ path, kind: 'file', ...(!isTextFile(path) && { modified: (await stat(full).catch(() => null))?.mtimeMs }) })
      }
    }
  }
  await walk(root)
  return found.sort((a, b) => a.path.localeCompare(b.path))
}

/** What makes Claude Code behave differently in this folder, and can run programs. */
export async function claudeFiles(root: string, files: FileEntry[]): Promise<string[]> {
  const found = (await readdir(root)).filter(name => /^(\.claude|\.mcp\.json|CLAUDE(\.local)?\.md)$/i.test(name))
  found.push(...files.map(f => f.path).filter(path => /\/CLAUDE(\.local)?\.md$/i.test(path)))
  // Git runs what these name, and Claude Code runs Git.
  const config = await readFile(join(root, '.git', 'config'), 'utf8').catch(() => '')
  if (/^\s*(\[.*\]\s*)?(fsmonitor|hooksPath|sshCommand|editor|pager|askpass|textconv|clean|smudge|process|command|helper|program|cmd|driver|path)\s*=(?!\s*(true|false)\s*$)/im.test(config)) found.push('.git/config')
  if ((await readdir(join(root, '.git', 'hooks')).catch(() => [])).some(name => !name.endsWith('.sample'))) found.push('.git/hooks')
  return found
}

/** Reads the project's text files, leaving out the content of those the browser has already. */
export async function readSources(root: string, files: FileEntry[], known: Record<string, string> = {}) {
  const sources: Record<string, Source> = {}
  const unchanged: string[] = []
  await Promise.all(files.map(async f => {
    if (f.kind !== 'file' || !isTextFile(f.path)) return
    const source = await readSource(root, f.path).catch(() => null)
    if (source && Object.hasOwn(known, f.path) && known[f.path] === source.version) unchanged.push(f.path)
    else if (source) sources[f.path] = source
  }))
  return { sources, unchanged }
}

export async function readSource(root: string, path: string): Promise<Source> {
  const full = await inside(root, path)
  const info = await stat(full).catch(() => { throw new HttpError(404, `“${path}” does not exist.`) })
  if (info.size > maxTextSize) throw new HttpError(413, `“${path}” is too large to edit here.`)
  const bytes = await readFile(full)
  const content = bytes.toString('utf8')
  // Saving a file we could not decode would damage it, so it is not opened at all.
  if (!Buffer.from(content, 'utf8').equals(bytes)) throw new HttpError(415, `“${path}” is not UTF-8 text.`)
  return { content, version: versionOf(bytes) }
}

const queues = new Map<string, Promise<unknown>>()
/** Runs work with the same key one after another, so a check and the write after it belong together. */
export function inTurn<T>(key: string, work: () => Promise<T>): Promise<T> {
  const next = (queues.get(key) ?? Promise.resolve()).then(work, work)
  const settled = next.catch(() => {})
  queues.set(key, settled)
  void settled.then(() => { if (queues.get(key) === settled) queues.delete(key) })
  return next
}

export async function saveSource(root: string, path: string, content: string, base: string): Promise<string> {
  return inTurn(root, async () => {
    const full = await inside(root, path)
    const now = await readFile(full).catch(e => { if (missing(e)) return null; throw e })
    if (!now) throw new HttpError(409, `“${path}” was deleted or moved.`)
    const version = versionOf(content)
    const current = versionOf(now)
    if (current !== base && current !== version) throw new HttpError(409, `“${path}” was changed by another program.`)
    if (current !== version) await writeAtomically(await realpath(full), content)
    return version
  })
}

export function createFile(root: string, path: string, content: string | Buffer) {
  return inTurn(root, async () => {
    const full = await inside(root, path)
    await mkdir(dirname(full), { recursive: true })
    await writeFile(full, content, { flag: 'wx' }).catch(e => {
      throw e.code === 'EEXIST' ? new HttpError(409, `“${path}” already exists.`) : e
    })
  })
}

export function createFolder(root: string, path: string) {
  return inTurn(root, async () => {
    await mkdir(await inside(root, path)).catch(e => {
      throw e.code === 'EEXIST' ? new HttpError(409, `“${path}” already exists.`) : e
    })
  })
}

export function move(root: string, from: string, to: string) {
  return inTurn(root, async () => {
    const source = await inside(root, from)
    const target = await inside(root, to)
    if (target.startsWith(source + sep)) throw new HttpError(400, 'A folder cannot be moved into itself.')
    if (await lstat(target).then(() => true, () => false)) throw new HttpError(409, `“${to}” already exists.`)
    await mkdir(dirname(target), { recursive: true })
    await rename(source, target)
  })
}

/** Deleting only moves things to the project's own trash folder. */
export function trash(root: string, path: string) {
  return inTurn(root, async () => {
    const source = await inside(root, path)
    const bin = join(await privateFolder(root, 'trash'), new Date().toISOString().replace(/[:.]/g, '-'))
    await mkdir(join(bin, dirname(path)), { recursive: true })
    await rename(source, join(bin, path)).catch(e => { throw missing(e) ? new HttpError(404, `“${path}” does not exist.`) : e })
  })
}

export async function listProjects(): Promise<ProjectInfo[]> {
  await mkdir(folders.projects, { recursive: true })
  const items = await readdir(folders.projects)
  const projects = await Promise.all(items.filter(n => !n.startsWith('.')).map(async name => {
    const full = join(folders.projects, name)
    const info = await stat(full).catch(() => null)
    if (!info?.isDirectory()) return null
    const inner = await readdir(full, { withFileTypes: true }).catch(() => [])
    const times = await Promise.all(inner.filter(f => f.isFile()).map(f => stat(join(full, f.name)).then(s => s.mtimeMs, () => 0)))
    return { name, modified: Math.max(info.mtimeMs, ...times) }
  }))
  return projects.filter(p => p !== null).sort((a, b) => b.modified - a.modified)
}

const templateFolders = () => [join(folders.config, 'templates'), folders.builtinTemplates]

/** The user's own templates come first, and hide built-in ones with the same name. */
export async function listTemplates(): Promise<Template[]> {
  const own: string[] = await readdir(join(folders.config, 'templates'), { withFileTypes: true }).then(l => l.filter(d => d.isDirectory() && !d.name.startsWith('.')).map(d => d.name).sort(), () => [])
  const builtin: Record<string, string> = JSON.parse(await readFile(join(folders.builtinTemplates, 'descriptions.json'), 'utf8'))
  return [...own.map(name => ({ name })), ...Object.entries(builtin).filter(([name]) => !own.includes(name)).map(([name, description]) => ({ name, description }))]
}

export async function createProject(name: string, template: string) {
  checkName(name)
  checkName(template)
  let from: string | undefined
  for (const folder of templateFolders()) {
    if (await stat(join(folder, template)).then(s => s.isDirectory(), () => false)) { from = join(folder, template); break }
  }
  if (!from) throw new HttpError(404, `There is no template called “${template}”.`)
  const target = join(folders.projects, name)
  await mkdir(folders.projects, { recursive: true })
  await mkdir(target).catch(e => { throw e.code === 'EEXIST' ? new HttpError(409, `“${name}” already exists.`) : e })
  for (const f of await listFiles(from)) {
    if (f.kind === 'folder') await mkdir(join(target, f.path), { recursive: true })
    else if ((await lstat(join(from, f.path))).isFile()) await copyFile(join(from, f.path), join(target, f.path), constants.COPYFILE_EXCL)
  }
}

/** Underpine's own folder in a project. A link there could make us write somewhere else. */
async function privateFolder(root: string, ...parts: string[]): Promise<string> {
  let folder = root
  for (const part of ['.underpine', ...parts]) {
    folder = join(folder, part)
    await mkdir(folder).catch(e => { if (e.code !== 'EEXIST') throw e })
    if (!(await lstat(folder)).isDirectory()) throw new HttpError(400, `${relative(root, folder)} in this project is not an ordinary folder.`)
  }
  return folder
}

export async function readConfig(root: string): Promise<ProjectConfig> {
  const file = join(root, '.underpine', 'project.json')
  const real = await realpath(file).catch(() => '')
  const small = real === file && await stat(file).then(s => s.isFile() && s.size < 100_000)
  // A damaged file, for example after a Git conflict, only means going back to the defaults.
  const saved = small ? await readFile(file, 'utf8').then(JSON.parse).catch(() => null) : null
  const engine = ['pdflatex', 'xelatex', 'lualatex'].includes(saved?.engine) ? saved.engine : 'pdflatex'
  const files = (await listFiles(root)).filter(f => /\.(tex|ltx)$/i.test(f.path)).map(f => f.path)
  let mainFile: string = files.includes(saved?.mainFile) ? saved.mainFile : ''
  if (!mainFile) {
    const byDepth = files.sort((a, b) => a.split('/').length - b.split('/').length || Number(b === 'main.tex') - Number(a === 'main.tex'))
    for (const f of byDepth) {
      if (/^[^%\n]*\\documentclass/m.test(await readFile(join(root, f), 'utf8'))) { mainFile = f; break }
    }
    if (!mainFile && files.includes('main.tex')) mainFile = 'main.tex'
  }
  return { mainFile, engine }
}

export function writeConfig(root: string, config: ProjectConfig) {
  return inTurn(root, async () => {
    if (!['pdflatex', 'xelatex', 'lualatex'].includes(config.engine)) throw new HttpError(400, 'Unknown compiler.')
    if (config.mainFile) await inside(root, config.mainFile)
    await writeAtomically(join(await privateFolder(root), 'project.json'), JSON.stringify({ mainFile: config.mainFile, engine: config.engine }, null, 2) + '\n')
  })
}

const settingsFile = () => join(folders.config, 'settings.json')

export async function readSettings(): Promise<Settings> {
  const text = await readFile(settingsFile(), 'utf8').catch(e => { if (missing(e)) return '{}'; throw e })
  try {
    return { ...defaultSettings, ...JSON.parse(text) }
  } catch {
    throw new HttpError(500, `${settingsFile()} is not valid JSON. Fix or remove it, then reload.`)
  }
}

export function changeSettings(change: Partial<Settings>): Promise<Settings> {
  return inTurn(settingsFile(), async () => {
    const now = await readSettings()
    const allowed = Object.fromEntries(Object.entries(change).filter(([k]) => Object.hasOwn(defaultSettings, k)))
    const next = { ...now, ...allowed }
    await mkdir(folders.config, { recursive: true })
    await writeAtomically(settingsFile(), JSON.stringify(next, null, 2) + '\n')
    return next
  })
}

// Trust belongs to one particular folder. Another folder put in its place later does not inherit it.
const trustFile = () => join(folders.config, 'trusted.json')
const readTrust = (): Promise<Record<string, string>> => readFile(trustFile(), 'utf8').then(JSON.parse).catch(e => { if (missing(e)) return {}; throw e })
const identity = (root: string) => stat(root).then(s => `${s.dev}:${s.ino}:${Math.round(s.birthtimeMs)}`)

export const isTrusted = async (root: string) => (await readTrust())[root] === await identity(root)

export function setTrusted(root: string, trusted: boolean) {
  return inTurn(trustFile(), async () => {
    const { [root]: _, ...rest } = await readTrust()
    await mkdir(folders.config, { recursive: true })
    await writeAtomically(trustFile(), JSON.stringify(trusted ? { ...rest, [root]: await identity(root) } : rest, null, 2) + '\n')
  })
}
