import { createHash, randomUUID } from 'node:crypto'
import { constants } from 'node:fs'
import { copyFile, lstat, mkdir, readFile, readdir, realpath, rename, rm, stat, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'
import { defaultSettings, isTextFile, type FileEntry, type ProjectConfig, type ProjectInfo, type Settings, type Source } from '../shared/types.ts'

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

async function writeAtomically(path: string, content: string | Buffer) {
  const mode = await stat(path).then(s => s.mode & 0o777, () => 0o644)
  const temporary = join(dirname(path), `.${basename(path)}.${randomUUID().slice(0, 8)}.tmp`)
  try {
    await writeFile(temporary, content, { mode })
    await rename(temporary, path)
  } catch (e) {
    await rm(temporary, { force: true })
    throw e
  }
}

function checkName(name: string) {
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
      } else if (item.isFile()) found.push({ path, kind: 'file' })
    }
  }
  await walk(root)
  return found.sort((a, b) => a.path.localeCompare(b.path))
}

export async function readSources(root: string, files: FileEntry[]): Promise<Record<string, Source>> {
  const sources: Record<string, Source> = {}
  await Promise.all(files.map(async f => {
    if (f.kind !== 'file' || !isTextFile(f.path)) return
    const source = await readSource(root, f.path).catch(() => null)
    if (source) sources[f.path] = source
  }))
  return sources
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

export async function saveSource(root: string, path: string, content: string, base: string): Promise<string> {
  const full = await inside(root, path)
  const now = await readFile(full).catch(e => { if (missing(e)) return null; throw e })
  if (!now) throw new HttpError(409, `“${path}” was deleted or moved.`)
  const version = versionOf(content)
  if (versionOf(now) !== base && versionOf(now) !== version) throw new HttpError(409, `“${path}” was changed by another program.`)
  if (versionOf(now) !== version) await writeAtomically(await realpath(full), content)
  return version
}

export async function createFile(root: string, path: string, content: string | Buffer) {
  const full = await inside(root, path)
  await mkdir(dirname(full), { recursive: true })
  await writeFile(full, content, { flag: 'wx' }).catch(e => {
    throw e.code === 'EEXIST' ? new HttpError(409, `“${path}” already exists.`) : e
  })
}

export async function createFolder(root: string, path: string) {
  await mkdir(await inside(root, path)).catch(e => {
    throw e.code === 'EEXIST' ? new HttpError(409, `“${path}” already exists.`) : e
  })
}

export async function move(root: string, from: string, to: string) {
  const source = await inside(root, from)
  const target = await inside(root, to)
  if (target.startsWith(source + sep)) throw new HttpError(400, 'A folder cannot be moved into itself.')
  if (await lstat(target).then(() => true, () => false)) throw new HttpError(409, `“${to}” already exists.`)
  await mkdir(dirname(target), { recursive: true })
  await rename(source, target)
}

/** Deleting only moves things to the project's own trash folder. */
export async function trash(root: string, path: string) {
  const source = await inside(root, path)
  const bin = join(root, '.underpine', 'trash', new Date().toISOString().replace(/[:.]/g, '-'))
  await mkdir(join(bin, dirname(path)), { recursive: true })
  await rename(source, join(bin, path)).catch(e => { throw missing(e) ? new HttpError(404, `“${path}” does not exist.`) : e })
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

export async function listTemplates(): Promise<string[]> {
  const names = await Promise.all(templateFolders().map(f => readdir(f, { withFileTypes: true }).then(l => l.filter(d => d.isDirectory() && !d.name.startsWith('.')).map(d => d.name), () => [])))
  return [...new Set(names.flat())].sort()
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
    else await copyFile(join(from, f.path), join(target, f.path), constants.COPYFILE_EXCL)
  }
}

export async function readConfig(root: string): Promise<ProjectConfig> {
  const saved = await readFile(join(root, '.underpine', 'project.json'), 'utf8').then(JSON.parse, () => ({}))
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

export async function writeConfig(root: string, config: ProjectConfig) {
  if (!['pdflatex', 'xelatex', 'lualatex'].includes(config.engine)) throw new HttpError(400, 'Unknown compiler.')
  if (config.mainFile) await inside(root, config.mainFile)
  await mkdir(join(root, '.underpine'), { recursive: true })
  await writeAtomically(join(root, '.underpine', 'project.json'), JSON.stringify({ mainFile: config.mainFile, engine: config.engine }, null, 2) + '\n')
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

export async function writeSettings(settings: Settings) {
  await mkdir(folders.config, { recursive: true })
  await writeAtomically(settingsFile(), JSON.stringify(settings, null, 2) + '\n')
}
