import type { CompileResult, ImportFile, OpenedProject, OpenView, PdfBox, ProjectConfig, ProjectInfo, Settings, Status } from '../shared/types.ts'
import { keyHeader, keyWorks } from './key.ts'

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function request<T>(method: string, url: string, data?: unknown): Promise<T> {
  const binary = data instanceof Blob
  let response: Response
  try {
    response = await fetch(url, {
      method,
      headers: { ...keyHeader(), ...(data === undefined ? {} : { 'Content-Type': binary ? 'application/octet-stream' : 'application/json' }) },
      body: data === undefined ? undefined : binary ? data : JSON.stringify(data),
    })
  } catch {
    throw new ApiError(0, 'Underpine is not running. Start it again in the terminal.')
  }
  const result = await response.json().catch(() => ({}))
  if (!response.ok) throw new ApiError(response.status, result.message ?? `The request failed (${response.status}).`)
  keyWorks()
  return result as T
}

/** Fetches a file as an address that images and downloads can use. Revoke it when done. */
export async function objectUrl(url: string, type?: string): Promise<string> {
  const response = await fetch(url, { headers: keyHeader() })
  if (!response.ok) throw new ApiError(response.status, (await response.json().catch(() => ({}))).message ?? 'The file could not be read.')
  const data = await response.blob()
  return URL.createObjectURL(type ? new Blob([data], { type }) : data)
}

/** Listens to server-sent events and reconnects when the connection drops. Returns a function that stops it. */
export function listen(url: string, onEvent: (data: string) => void, onReconnect: () => void): () => void {
  const stopping = new AbortController()
  void (async () => {
    for (let round = 0; !stopping.signal.aborted; round++) {
      try {
        const response = await fetch(url, { headers: keyHeader(), signal: stopping.signal })
        if (!response.ok || !response.body) throw new Error('No events')
        if (round) onReconnect()
        let text = ''
        for (const reader = response.body.pipeThrough(new TextDecoderStream()).getReader(); ; ) {
          const { value, done } = await reader.read()
          if (done) break
          const events = (text + value).split('\n\n')
          text = events.pop()!
          for (const e of events) if (e.startsWith('data: ')) onEvent(e.slice(6))
        }
      } catch { /* try again below */ }
      await new Promise(r => setTimeout(r, 2000))
    }
  })()
  return () => stopping.abort()
}

export const api = {
  status: () => request<Status>('GET', '/api/status'),
  settings: () => request<Settings>('GET', '/api/settings'),
  saveSettings: (change: Partial<Settings>) => request<Settings>('PATCH', '/api/settings', change),
  lookup: (id: string) => request<{ bibtex: string }>('POST', '/api/lookup', { id }),
  projects: () => request<ProjectInfo[]>('GET', '/api/projects'),
  createProject: (name: string, template: string) => request<{ name: string }>('POST', '/api/projects', { name, template }),
  importMarkdown: (name: string, files: ImportFile[]) => request<{ name: string }>('POST', '/api/import', { name, files }),
}

export function projectApi(name: string) {
  const at = `/api/projects/${encodeURIComponent(name)}`
  return {
    /** `known` maps the files the browser has to their versions, so only changes are sent back. */
    open: (known: Record<string, string>) => request<OpenedProject>('POST', `${at}/open`, { known }),
    trust: (trusted: boolean) => request('PUT', `${at}/trust`, { trusted }),
    saveConfig: (c: ProjectConfig) => request<ProjectConfig>('PUT', `${at}/config`, c),
    save: (path: string, content: string, base: string) => request<{ version: string }>('PUT', `${at}/source`, { path, content, base }),
    create: (path: string, kind: 'file' | 'folder') => request('POST', `${at}/files`, { path, kind }),
    upload: (path: string, file: File) => request<{ path: string }>('POST', `${at}/upload?path=${encodeURIComponent(path)}`, new Blob([file])),
    move: (from: string, to: string) => request('POST', `${at}/move`, { from, to }),
    trash: (path: string) => request('POST', `${at}/trash`, { path }),
    compile: (chapter: string | null) => request<CompileResult>('POST', `${at}/compile`, { chapter }),
    stop: (when: 'now' | 'after pass') => request('POST', `${at}/stop`, { when }),
    view: (v: Omit<OpenView, 'project'>) => request('PUT', `${at}/view`, v),
    toPdf: (path: string, line: number) => request<{ box: PdfBox | null }>('GET', `${at}/to-pdf?path=${encodeURIComponent(path)}&line=${line}`),
    toSource: (page: number, x: number, y: number) => request<{ place: { path: string; line: number } | null }>('GET', `${at}/to-source?page=${page}&x=${x}&y=${y}`),
    pdfUrl: `${at}/pdf`,
    rawUrl: (path: string) => `${at}/raw?path=${encodeURIComponent(path)}`,
    eventsUrl: `${at}/events`,
  }
}
