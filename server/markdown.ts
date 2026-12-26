import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdir, realpath, rm, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'
import type { ImportFile } from '../shared/types.ts'
import { epsToPdf } from './eps.ts'
import { checkName, folders, HttpError, inTurn } from './files.ts'
import { confined, findProgram } from './sandbox.ts'

const run = promisify(execFile)
const writer = join(import.meta.dirname, 'markdown.lua')
// Citations are pandoc's own, so a text that has them follows pandoc's rules. Others follow GitHub's, where a
// list needs no empty line before it. Mixing the two would turn a line that happens to start with “(b)” into a list.
const github = '+lists_without_preceding_blankline-blank_before_header-blank_before_blockquote-fancy_lists-example_lists+gfm_auto_identifiers'
const dialect = (markdown: string) => `markdown+autolink_bare_uris+tex_math_single_backslash+mark${/\[-?@|^bibliography:/m.test(markdown) ? '' : github}`

/** Where pandoc is, or null when it is missing or older than 3.0, which cannot use our writer. */
export async function findPandoc(): Promise<string | null> {
  const found = await findProgram('pandoc')
  if (!found) return null
  const version = await run(found, ['--version'], { timeout: 10_000 }).then(r => r.stdout, () => '')
  return Number(/^pandoc\S* (\d+)/.exec(version)?.[1]) >= 3 ? realpath(found) : null
}

/** Names end up in LaTeX, where most signs mean something. markdown.lua changes the names in the text in the same way. */
const plain = (name: string) => name.replace(/[^\w.\-\u0080-\uffff]/g, '-')

function text(name: string, data: Buffer) {
  const content = data.toString('utf8')
  if (!Buffer.from(content, 'utf8').equals(data)) throw new HttpError(415, `“${name}” is not UTF-8 text.`)
  // An accent on its own after its letter is something pdfLaTeX cannot show, so the two are joined.
  return content.normalize('NFC')
}

/** Other programs accept a bare & or _ in a .bib file, where LaTeX stops. Lines with addresses or formulas stay as they are. */
const escapeSigns = (bib: string) => bib.split('\n').map(line => {
  if (/\b(url|doi|file|eprint|pdf)\s*=|\\url|https?:|\$/i.test(line)) return line
  const safe = line.replace(/(?<!\\)&(amp;)?/g, '\\&')
  return /^\s*(title|booktitle|journal|publisher)\s*=/i.test(line) ? safe.replace(/(?<!\\)_/g, '\\_') : safe
}).join('\n')

async function toProjectFile({ name, data }: ImportFile): Promise<{ name: string; data: Buffer }> {
  const bytes = Buffer.from(data, 'base64')
  if (/\.bib$/i.test(name)) return { name: plain(name), data: Buffer.from(escapeSigns(text(name, bytes))) }
  if (!/\.(png|jpe?g|pdf|eps)$/i.test(name)) throw new HttpError(400, `“${name}” cannot be imported. Choose a Markdown file, .bib files and pictures.`)
  const pdf = /\.eps$/i.test(name) ? await epsToPdf(bytes) : null
  return { name: pdf ? plain(name).replace(/eps$/i, 'pdf') : plain(name), data: pdf ?? bytes }
}

/** Makes a project from a Markdown file with its .bib files and pictures. Nothing is made unless all of it works. */
export async function importMarkdown(name: string, given: ImportFile[]) {
  checkName(name)
  for (const f of given) checkName(f.name)
  const documents = given.filter(f => /\.(md|markdown)$/i.test(f.name))
  if (documents.length !== 1) throw new HttpError(400, 'Choose one Markdown file, together with its .bib files and pictures.')
  const markdown = text(documents[0].name, Buffer.from(documents[0].data, 'base64'))
  const target = join(folders.projects, name)
  if (await stat(target).catch(() => null)) throw new HttpError(409, `“${name}” already exists.`)
  const made = await Promise.all(given.filter(f => f !== documents[0]).map(toProjectFile))
  if (new Set(made.map(f => f.name.toLowerCase())).size < made.length) throw new HttpError(400, 'Two of the files have the same name.')
  made.push({ name: 'main.tex', data: Buffer.from(await inTurn('markdown', () => convert(markdown, made))) })

  await mkdir(folders.projects, { recursive: true })
  await mkdir(target).catch(e => { throw e.code === 'EEXIST' ? new HttpError(409, `“${name}” already exists.`) : e })
  try {
    for (const f of made) await writeFile(join(target, f.name), f.data, { flag: 'wx' })
  } catch (e) {
    await rm(target, { recursive: true, force: true })
    throw e
  }
}

async function convert(markdown: string, others: { name: string; data: Buffer }[]): Promise<string> {
  const pandoc = await findPandoc()
  if (!pandoc) throw new HttpError(400, 'Importing Markdown needs pandoc 3 or newer.')
  const folder = join(folders.cache, 'import', randomUUID())
  const input = join(folder, 'input')
  await mkdir(input, { recursive: true })
  try {
    // The writer reads the .bib files, but only needs to know which pictures there are.
    for (const f of others) await writeFile(join(input, f.name), /\.bib$/i.test(f.name) ? f.data : '')
    await writeFile(join(folder, 'document.md'), markdown)
    const limits = await findProgram('prlimit') ? ['prlimit', '--as=3000000000', '--'] : []
    const { file, args, env } = await confined([...limits, pandoc, '--sandbox', '--no-highlight', '-f', dialect(markdown), '-t', writer, '../document.md'],
      { root: input, cache: join(folder, 'texmf-var'), writable: [], readonly: [join(folder, 'document.md'), pandoc, writer] })
    return (await run(file, args, { cwd: input, env, timeout: 30_000, killSignal: 'SIGKILL', maxBuffer: 20_000_000 })).stdout
  } catch (e) {
    console.error('Pandoc failed:', (e as { stderr?: string }).stderr || e)
    throw new HttpError(400, 'Pandoc could not convert this Markdown file.')
  } finally { await rm(folder, { recursive: true, force: true }) }
}
