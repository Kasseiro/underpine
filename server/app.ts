import fastifyStatic from '@fastify/static'
import { watch } from 'chokidar'
import Fastify from 'fastify'
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { join, relative } from 'node:path'
import type { ProjectConfig, Settings, Status } from '../shared/types.ts'
import { compile, findTools, pdfPath, pdfToSource, pdfVersion, sourceToPdf, stopAll, stopCompile } from './compile.ts'
import * as files from './files.ts'
import { HttpError } from './files.ts'
import { lookup } from './lookup.ts'

const localHost = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/
const string = { type: 'string' } as const
const body = (properties: object, required = Object.keys(properties)) => ({ schema: { body: { type: 'object', properties, required } } })

type P = { Params: { name: string } }

export async function createApp(webFolder?: string) {
  const app = Fastify({ bodyLimit: 64 * 1024 * 1024 })
  const root = (r: { params: unknown }) => files.projectRoot((r.params as { name: string }).name)

  // This server can write files and start programs, so only its own page may talk to it.
  // The Host check also stops other sites from reaching it by pointing their name at 127.0.0.1.
  app.addHook('onRequest', async request => {
    const { host, origin } = request.headers
    if (!localHost.test(host ?? '')) throw new HttpError(403, 'Underpine only answers on localhost.')
    if (origin && !(URL.canParse(origin) && localHost.test(new URL(origin).host))) throw new HttpError(403, 'Requests from other sites are refused.')
    if (request.headers['sec-fetch-site'] === 'cross-site') throw new HttpError(403, 'Requests from other sites are refused.')
  })
  app.addHook('onSend', async (_, reply) => {
    reply.header('X-Content-Type-Options', 'nosniff').header('X-Frame-Options', 'DENY')
  })
  app.setErrorHandler((error: Error & { statusCode?: number }, _, reply) => {
    const code = error.statusCode ?? 500
    if (code >= 500 && !(error instanceof HttpError)) console.error(error)
    reply.code(code).send({ message: error.message })
  })
  app.removeContentTypeParser('text/plain')
  app.addContentTypeParser('application/octet-stream', { parseAs: 'buffer' }, (_, data, done) => done(null, data))

  app.get('/api/status', async (): Promise<Status> => ({
    tools: await findTools(), projectsFolder: files.folders.projects, templates: await files.listTemplates(),
  }))
  app.get('/api/settings', files.readSettings)
  app.put<{ Body: Settings }>('/api/settings', async r => { await files.writeSettings(r.body); return r.body })
  app.post<{ Body: { id: string } }>('/api/lookup', body({ id: string }), async r => ({ bibtex: await lookup(r.body.id) }))

  app.get('/api/projects', files.listProjects)
  app.post<{ Body: { name: string; template: string } }>('/api/projects', body({ name: string, template: string }), async r => {
    await files.createProject(r.body.name, r.body.template)
    return { name: r.body.name }
  })

  app.get<P>('/api/projects/:name', async r => {
    const at = await root(r)
    const list = await files.listFiles(at)
    const config = await files.readConfig(at)
    return { files: list, sources: await files.readSources(at, list), config, pdfVersion: config.mainFile ? await pdfVersion(at, config.mainFile) : null }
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
  app.post<P & { Querystring: { path: string }; Body: Buffer }>('/api/projects/:name/upload', async r => {
    if (!Buffer.isBuffer(r.body)) throw new HttpError(415, 'Send the file as application/octet-stream.')
    await files.createFile(await root(r), r.query.path, r.body)
    return {}
  })
  app.post<P & { Body: { from: string; to: string } }>('/api/projects/:name/move', body({ from: string, to: string }), async r => {
    await files.move(await root(r), r.body.from, r.body.to)
    return {}
  })
  app.post<P & { Body: { path: string } }>('/api/projects/:name/trash', body({ path: string }), async r => {
    await files.trash(await root(r), r.body.path)
    return {}
  })
  app.get<P & { Querystring: { path: string } }>('/api/projects/:name/raw', async (r, reply) => {
    const full = await files.inside(await root(r), r.query.path)
    if (!(await stat(full).catch(() => null))?.isFile()) throw new HttpError(404, 'That file does not exist.')
    const types: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml' }
    // SVG files can carry scripts; the sandbox keeps them from running if one is opened directly.
    return reply.header('Content-Security-Policy', "sandbox; default-src 'none'; style-src 'unsafe-inline'")
      .type(types[full.split('.').pop()!.toLowerCase()] ?? 'application/octet-stream').send(createReadStream(full))
  })

  app.post<P>('/api/projects/:name/compile', async r => {
    const at = await root(r)
    const settings = await files.readSettings()
    return compile(at, await files.readConfig(at), settings.trusted.includes((r.params as { name: string }).name))
  })
  app.post<P>('/api/projects/:name/stop', async r => { await stopCompile(await root(r)); return {} })
  app.get<P & { Querystring: { download?: string } }>('/api/projects/:name/pdf', async (r, reply) => {
    const at = await root(r)
    const pdf = pdfPath(at, (await files.readConfig(at)).mainFile || 'none')
    if (!await stat(pdf).catch(() => null)) throw new HttpError(404, 'There is no PDF yet.')
    if (r.query.download) reply.header('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent((r.params as { name: string }).name)}.pdf`)
    return reply.header('Cache-Control', 'no-store').type('application/pdf').send(createReadStream(pdf))
  })
  app.get<P & { Querystring: { path: string; line: string } }>('/api/projects/:name/to-pdf', async r => {
    const at = await root(r)
    return { box: await sourceToPdf(at, (await files.readConfig(at)).mainFile, r.query.path, Number(r.query.line) || 1) }
  })
  app.get<P & { Querystring: { page: string; x: string; y: string } }>('/api/projects/:name/to-source', async r => {
    const at = await root(r)
    const { page, x, y } = r.query
    return { place: await pdfToSource(at, (await files.readConfig(at)).mainFile, Number(page) || 1, Number(x) || 0, Number(y) || 0) }
  })

  const streams = new Set<() => void>()
  app.get<P>('/api/projects/:name/events', async (r, reply) => {
    const at = await root(r)
    reply.hijack()
    reply.raw.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' })
    reply.raw.write(':\n\n')
    const watcher = watch(at, { ignoreInitial: true, ignored: p => /(^|\/)(\.|node_modules(\/|$))/.test(relative(at, p)) })
    let timer: NodeJS.Timeout | undefined
    watcher.on('all', () => {
      clearTimeout(timer)
      timer = setTimeout(() => reply.raw.write('data: changed\n\n'), 150)
    })
    watcher.on('error', e => console.error('Watching for changes failed:', e))
    const close = () => { clearTimeout(timer); streams.delete(close); void watcher.close(); reply.raw.end() }
    streams.add(close)
    r.raw.on('close', close)
  })
  app.addHook('preClose', async () => { for (const close of [...streams]) close(); await stopAll() })

  if (webFolder) await app.register(fastifyStatic, { root: join(webFolder) })
  return app
}
