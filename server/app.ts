import fastifyStatic from '@fastify/static'
import { watch } from 'chokidar'
import Fastify from 'fastify'
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { extname, join, relative } from 'node:path'
import type { Issue, OpenedProject, OpenView, ProjectConfig, ProjectEvent, Settings, Status } from '../shared/types.ts'
import { compile, findTools, forget, passDone, pdfIsChapter, pdfPath, pdfToSource, pdfVersion, sourceToPdf, stopAfterPass, stopAll, stopCompile } from './compile.ts'
import { epsToPdf } from './eps.ts'
import * as files from './files.ts'
import { HttpError } from './files.ts'
import { newPass, sameKey, usePass } from './key.ts'
import { lookup } from './lookup.ts'
import { version } from './running.ts'
import { sandboxWorks } from './sandbox.ts'

const localHost = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/
/** Keeps the page, which holds the key, from running or loading anything that is not part of the app. */
const policy = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self' data: blob:; connect-src 'self'; worker-src 'self' blob:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
const string = { type: 'string' } as const
const body = (properties: object, required = Object.keys(properties)) => ({ schema: { body: { type: 'object', properties, required } } })

const query = (...names: string[]) => ({ schema: { querystring: { type: 'object', properties: Object.fromEntries(names.map(n => [n, string])), required: names } } })

/** For pasting into a terminal: a Unix shell, or PowerShell, which also reads curly quotes as quotes. */
const quoted = (s: string) => (/^[\w./-]+$/.test(s) ? s : `'${files.windows ? s.replace(/['‘’‚‛]/g, '$&$&') : s.replaceAll("'", `'\\''`)}'`)
const claudeCommand = `claude mcp add --scope user underpine -- ${quoted(process.execPath)} ${quoted(join(import.meta.dirname, `mcp${extname(import.meta.filename)}`))}`

type P = { Params: { name: string } }

export async function createApp({ key, webFolder, quit }: { key: string; webFolder?: string; quit?: () => void }) {
  const app = Fastify({ bodyLimit: 64 * 1024 * 1024 })
  const root = (r: { params: unknown }) => files.projectRoot((r.params as { name: string }).name)

  // This server can write files and start programs, so only its own page may talk to it.
  // The Host check also stops other sites from reaching it by pointing their name at 127.0.0.1.
  app.addHook('onRequest', async request => {
    const { host, origin } = request.headers
    if (!localHost.test(host ?? '')) throw new HttpError(403, 'Underpine only answers on localhost.')
    if (origin && !(URL.canParse(origin) && new URL(origin).host === host)) throw new HttpError(403, 'Requests from other sites are refused.')
    if (request.headers['sec-fetch-site'] === 'cross-site' && request.routeOptions.url?.startsWith('/api/')) throw new HttpError(403, 'Requests from other sites are refused.')
    // Being on this computer is not enough: other accounts can reach the port too. The matched route
    // decides, not the text of the address, which can spell the same route in many ways.
    if (request.routeOptions.url?.startsWith('/api/') && !sameKey(String(request.headers['x-underpine-key'] ?? ''), key)) {
      throw new HttpError(401, 'Underpine has been started again since this page was opened. Open it from its icon, or with the new link in the terminal.')
    }
  })
  app.addHook('onSend', async (_, reply) => {
    reply.header('X-Content-Type-Options', 'nosniff').header('X-Frame-Options', 'DENY')
    if (!reply.hasHeader('Content-Security-Policy')) reply.header('Content-Security-Policy', policy)
  })
  app.setErrorHandler((error: Error & { statusCode?: number }, _, reply) => {
    const code = error.statusCode ?? 500
    if (code >= 500 && !(error instanceof HttpError)) console.error(error)
    reply.code(code).send({ message: error.message })
  })
  app.removeContentTypeParser('text/plain')
  app.addContentTypeParser('application/octet-stream', { parseAs: 'buffer' }, (_, data, done) => done(null, data))

  app.get('/api/status', async (): Promise<Status> => ({
    tools: await findTools(), sandbox: await sandboxWorks(), projectsFolder: files.folders.projects, templates: await files.listTemplates(), claudeCommand, version,
  }))
  app.post('/api/pass', async () => ({ pass: newPass() }))
  app.post<{ Body: { pass: string } }>('/pass', body({ pass: string }), async r => {
    if (!usePass(r.body.pass)) throw new HttpError(401, 'This link has been used already. Open Underpine from its icon again.')
    return { key }
  })
  app.post('/api/quit', async (_, reply) => {
    reply.raw.once('finish', () => quit?.())
    return {}
  })
  app.get('/api/settings', files.readSettings)
  app.patch<{ Body: Partial<Settings> }>('/api/settings', { schema: { body: { type: 'object' } } }, r => files.changeSettings(r.body))
  app.post<{ Body: { id: string } }>('/api/lookup', body({ id: string }), async r => ({ bibtex: await lookup(r.body.id) }))

  app.get('/api/projects', files.listProjects)
  app.post<{ Body: { name: string; template: string } }>('/api/projects', body({ name: string, template: string }), async r => {
    await files.createProject(r.body.name, r.body.template)
    await forget(await files.projectRoot(r.body.name))
    return { name: r.body.name }
  })

  app.post<P & { Body: { known: Record<string, string> } }>('/api/projects/:name/open', body({ known: { type: 'object', additionalProperties: string } }), async (r): Promise<OpenedProject> => {
    const at = await root(r)
    const list = await files.listFiles(at)
    const [config, trusted, found, texts] = await Promise.all([files.readConfig(at), files.isTrusted(at), files.claudeFiles(at, list), files.readSources(at, list, r.body.known)])
    return { files: list, ...texts, config, trusted, claude: { start: files.windows ? `Set-Location -LiteralPath ${quoted(at)}\nclaude` : `cd ${quoted(at)} && claude`, files: found }, chapterOnly: await pdfIsChapter(at, config.mainFile), pdfVersion: config.mainFile ? await pdfVersion(at, config.mainFile) : null }
  })
  app.put<P & { Body: { trusted: boolean } }>('/api/projects/:name/trust', body({ trusted: { type: 'boolean' } }), async r => {
    await files.setTrusted(await root(r), r.body.trusted)
    return {}
  })
  app.put<P & { Body: ProjectConfig }>('/api/projects/:name/config', body({ mainFile: string, engine: string }), async r => {
    const at = await root(r)
    await files.writeConfig(at, r.body)
    return files.readConfig(at)
  })

  app.put<P & { Body: { path: string; content: string; base: string } }>('/api/projects/:name/source', body({ path: string, content: string, base: string }), async r => ({
    version: await files.saveSource(await root(r), r.body.path, r.body.content, r.body.base),
  }))
  app.post<P & { Body: { path: string; kind: string } }>('/api/projects/:name/files', body({ path: string, kind: string }), async r => {
    const at = await root(r)
    if (r.body.kind === 'folder') await files.createFolder(at, r.body.path)
    else await files.createFile(at, r.body.path, '')
    return {}
  })
  app.post<P & { Querystring: { path: string }; Body: Buffer }>('/api/projects/:name/upload', query('path'), async r => {
    if (!Buffer.isBuffer(r.body)) throw new HttpError(415, 'Send the file as application/octet-stream.')
    const at = await root(r)
    const pdf = /\.eps$/i.test(r.query.path) ? await epsToPdf(r.body) : null
    const path = pdf ? r.query.path.replace(/eps$/i, 'pdf') : r.query.path
    await files.createFile(at, path, pdf ?? r.body)
    return { path }
  })
  app.post<P & { Body: { from: string; to: string } }>('/api/projects/:name/move', body({ from: string, to: string }), async r => {
    await files.move(await root(r), r.body.from, r.body.to)
    return {}
  })
  app.post<P & { Body: { path: string } }>('/api/projects/:name/trash', body({ path: string }), async r => {
    await files.trash(await root(r), r.body.path)
    return {}
  })
  app.get<P & { Querystring: { path: string } }>('/api/projects/:name/raw', query('path'), async (r, reply) => {
    const full = await files.inside(await root(r), r.query.path)
    if (!(await stat(full).catch(() => null))?.isFile()) throw new HttpError(404, 'That file does not exist.')
    const types: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml' }
    // SVG files can carry scripts; the sandbox keeps them from running if one is opened directly.
    return reply.header('Content-Security-Policy', "sandbox; default-src 'none'; style-src 'unsafe-inline'")
      .type(types[full.split('.').pop()!.toLowerCase()] ?? 'application/octet-stream').send(createReadStream(full))
  })

  app.post<P & { Body: { chapter: string | null; announce?: boolean } }>('/api/projects/:name/compile', body({ chapter: { type: ['string', 'null'] }, announce: { type: 'boolean' } }, ['chapter']), async r => {
    const at = await root(r)
    const result = await compile(at, await files.readConfig(at), { trusted: await files.isTrusted(at), chapter: r.body.chapter })
    if (r.body.announce && result.status !== 'stopped') tell(at, { type: 'compiled', result })
    return result
  })
  app.post<P & { Body: { when: string } }>('/api/projects/:name/stop', body({ when: { enum: ['now', 'after pass'] } }), async r => {
    const at = await root(r)
    if (r.body.when === 'now') await stopCompile(at)
    else stopAfterPass(at)
    return {}
  })
  app.get<P>('/api/projects/:name/pdf', async (r, reply) => {
    const at = await root(r)
    const pdf = pdfPath(at, (await files.readConfig(at)).mainFile || 'none')
    if (!await stat(pdf).catch(() => null)) throw new HttpError(404, 'There is no PDF yet.')
    return reply.header('Cache-Control', 'no-store').type('application/pdf').send(createReadStream(pdf))
  })
  app.get<P & { Querystring: { path: string; line: string } }>('/api/projects/:name/to-pdf', query('path', 'line'), async r => {
    const at = await root(r)
    return { box: await sourceToPdf(at, (await files.readConfig(at)).mainFile, r.query.path, Number(r.query.line) || 1) }
  })
  app.get<P & { Querystring: { page: string; x: string; y: string } }>('/api/projects/:name/to-source', query('page', 'x', 'y'), async r => {
    const at = await root(r)
    const { page, x, y } = r.query
    return { place: await pdfToSource(at, (await files.readConfig(at)).mainFile, Number(page) || 1, Number(x) || 0, Number(y) || 0) }
  })

  let view: OpenView | null = null
  app.get('/api/view', async () => ({ view }))
  app.put<P & { Body: Omit<OpenView, 'project'> }>('/api/projects/:name/view', body({ path: string, fromLine: { type: 'integer' }, toLine: { type: 'integer' }, text: { type: 'string', maxLength: 50_000 }, cut: { type: 'boolean' }, unsaved: { type: 'boolean' } }), async r => {
    const { path, fromLine, toLine, text, cut, unsaved } = r.body
    await root(r)
    view = { project: r.params.name, path, fromLine, toLine, text, cut, unsaved }
    return {}
  })
  app.get<P>('/api/projects/:name/where', async r => {
    const at = await root(r)
    return { folder: at, pdf: pdfPath(at, (await files.readConfig(at)).mainFile || 'none') }
  })
  app.post<P & { Body: { path: string; line: number } }>('/api/projects/:name/show', body({ path: string, line: { type: 'integer', minimum: 1 } }), async r => {
    const at = await root(r)
    if (!(await stat(await files.inside(at, r.body.path)).catch(() => null))?.isFile()) throw new HttpError(404, `“${r.body.path}” does not exist.`)
    return { shown: tell(at, { type: 'show', path: r.body.path, line: r.body.line }) }
  })

  const streams = new Set<() => void>()
  const pages = new Map<(event: ProjectEvent) => void, string>()
  /** Sends an event to every page that has the project open, and says whether there was one. */
  const tell = (at: string, event: ProjectEvent) => {
    const open = [...pages].filter(([, root]) => root === at)
    for (const [send] of open) send(event)
    return open.length > 0
  }
  app.get<P>('/api/projects/:name/events', async (r, reply) => {
    const at = await root(r)
    reply.hijack()
    reply.raw.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' })
    reply.raw.write(':\n\n')
    const watcher = watch(at, { ignoreInitial: true, ignored: p => /(^|[\\/])(\.|node_modules([\\/]|$))/.test(relative(at, p)) })
    let timer: NodeJS.Timeout | undefined
    const send = (event: ProjectEvent) => reply.raw.write(`data: ${JSON.stringify(event)}\n\n`)
    const sendPass = (version: string | null, errors?: Issue[]) => send({ type: 'pass', version, errors })
    passDone.on(at, sendPass)
    pages.set(send, at)
    watcher.on('all', () => {
      clearTimeout(timer)
      timer = setTimeout(() => send({ type: 'changed' }), 150)
    })
    watcher.on('error', e => console.error('Watching for changes failed:', e))
    const close = () => {
      clearTimeout(timer)
      passDone.off(at, sendPass)
      pages.delete(send)
      if (view?.project === r.params.name && ![...pages.values()].includes(at)) view = null
      streams.delete(close)
      void watcher.close()
      reply.raw.end()
    }
    streams.add(close)
    r.raw.on('close', close)
  })
  app.addHook('preClose', async () => { for (const close of [...streams]) close(); await stopAll() })

  if (webFolder) await app.register(fastifyStatic, { root: join(webFolder) })
  return app
}
