import type { CompileResult, OpenedProject, PdfBox, ProjectConfig, ProjectInfo, Settings, Status } from '../shared/types.ts'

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
      headers: data === undefined ? {} : { 'Content-Type': binary ? 'application/octet-stream' : 'application/json' },
      body: data === undefined ? undefined : binary ? data : JSON.stringify(data),
    })
  } catch {
    throw new ApiError(0, 'Underpine is not running. Start it again in the terminal.')
  }
  const result = await response.json().catch(() => ({}))
  if (!response.ok) throw new ApiError(response.status, result.message ?? `The request failed (${response.status}).`)
  return result as T
}

export const api = {
  status: () => request<Status>('GET', '/api/status'),
  settings: () => request<Settings>('GET', '/api/settings'),
  saveSettings: (change: Partial<Settings>) => request<Settings>('PATCH', '/api/settings', change),
  lookup: (id: string) => request<{ bibtex: string }>('POST', '/api/lookup', { id }),
  projects: () => request<ProjectInfo[]>('GET', '/api/projects'),
  createProject: (name: string, template: string) => request<{ name: string }>('POST', '/api/projects', { name, template }),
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
    upload: (path: string, file: File) => request('POST', `${at}/upload?path=${encodeURIComponent(path)}`, new Blob([file])),
    move: (from: string, to: string) => request('POST', `${at}/move`, { from, to }),
    trash: (path: string) => request('POST', `${at}/trash`, { path }),
    compile: (chapter: string | null) => request<CompileResult>('POST', `${at}/compile`, { chapter }),
    stop: (when: 'now' | 'after pass') => request('POST', `${at}/stop`, { when }),
    toPdf: (path: string, line: number) => request<{ box: PdfBox | null }>('GET', `${at}/to-pdf?path=${encodeURIComponent(path)}&line=${line}`),
    toSource: (page: number, x: number, y: number) => request<{ place: { path: string; line: number } | null }>('GET', `${at}/to-source?page=${page}&x=${x}&y=${y}`),
    pdfUrl: `${at}/pdf`,
    rawUrl: (path: string) => `${at}/raw?path=${encodeURIComponent(path)}`,
    eventsUrl: `${at}/events`,
  }
}
