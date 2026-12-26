import { useSyncExternalStore } from 'react'
import { findDuplicates, parseBib, type BibEntry } from '../shared/bibtex.ts'
import { indexSources, outline, type Heading, type ProjectIndex } from '../shared/latex.ts'
import type { CompileResult, FileEntry, PdfBox, ProjectConfig, Settings } from '../shared/types.ts'
import { api, ApiError, projectApi } from './api.ts'

/** Minimal observable: components re-render when `changed` is called. */
class Observable {
  private listeners = new Set<() => void>()
  private revision = 0
  subscribe = (f: () => void) => { this.listeners.add(f); return () => { this.listeners.delete(f) } }
  snapshot = () => this.revision
  changed() { this.revision++; for (const f of [...this.listeners]) f() }
}
export function useStore<T extends Observable>(store: T): T {
  useSyncExternalStore(store.subscribe, store.snapshot)
  return store
}

class Notices extends Observable {
  list: { id: number; text: string; error: boolean }[] = []
  private next = 1
  show(text: string, error = false) {
    if (this.list.some(n => n.text === text)) return
    const id = this.next++
    this.list = [...this.list, { id, text, error }]
    this.changed()
    setTimeout(() => this.close(id), error ? 10_000 : 5000)
  }
  close(id: number) { this.list = this.list.filter(n => n.id !== id); this.changed() }
}
export const notices = new Notices()
export const report = (e: unknown) => notices.show(e instanceof Error ? e.message : String(e), true)

class SettingsStore extends Observable {
  value!: Settings
  private timer?: ReturnType<typeof setTimeout>
  async load() { this.value = await api.settings(); this.changed() }
  set(change: Partial<Settings>) {
    this.value = { ...this.value, ...change }
    this.changed()
    clearTimeout(this.timer)
    this.timer = setTimeout(() => void this.flush(), 300)
  }
  async flush() {
    clearTimeout(this.timer)
    await api.saveSettings(this.value).catch(report)
  }
}
export const settings = new SettingsStore()

interface OpenSource { content: string; saved: string; version: string }
export interface LibraryEntry extends BibEntry { path: string }

export interface Library {
  entries: LibraryEntry[]
  index: ProjectIndex
  uses: Map<string, number>
  missing: { key: string; path: string; line: number }[]
  unused: LibraryEntry[]
  duplicates: LibraryEntry[][]
}

export class ProjectStore extends Observable {
  readonly api
  files: FileEntry[] = []
  sources = new Map<string, OpenSource>()
  config: ProjectConfig = { mainFile: '', engine: 'pdflatex' }
  current = ''
  loaded = false
  loadError = ''
  conflicts = new Set<string>()
  compiling = false
  result: CompileResult | null = null
  pdfVersion: string | null = null
  /** Set to move the cursor; the number makes repeated jumps to one place count. */
  jump: { path: string; line: number; n: number } | null = null
  highlight: { box: PdfBox; n: number } | null = null
  cursorLine = 1

  private timers = new Map<string, ReturnType<typeof setTimeout>>()
  private saves = new Map<string, Promise<void>>()
  private compileTimer?: ReturnType<typeof setTimeout>
  private again = false
  private savesDone = 0
  private count = 0
  private events?: EventSource
  private cache: { edits: number; library?: Library; outline?: Heading[] } = { edits: -1 }
  private edits = 0
  readonly name: string

  constructor(name: string) {
    super()
    this.name = name
    this.api = projectApi(name)
  }

  start() {
    void this.refresh().then(() => {
      if (!this.current) this.open(this.config.mainFile || [...this.sources.keys()][0] || '')
    })
    this.events = new EventSource(this.api.eventsUrl)
    this.events.onmessage = () => void this.refresh()
    window.addEventListener('beforeunload', this.warnUnsaved)
    return () => {
      this.events?.close()
      clearTimeout(this.compileTimer)
      window.removeEventListener('beforeunload', this.warnUnsaved)
      void this.saveAll()
    }
  }

  private warnUnsaved = (e: BeforeUnloadEvent) => {
    if ([...this.sources.values()].some(s => s.content !== s.saved)) { void this.saveAll(); e.preventDefault() }
  }

  /** Takes over what is on disk, except where there are unsaved edits. */
  async refresh() {
    try {
      let p, before
      // A save that finished while we were reading makes the answer out of date, so read again.
      do { before = this.savesDone; p = await this.api.open() } while (before !== this.savesDone)
      this.files = p.files
      this.config = p.config
      if (!this.compiling) this.pdfVersion = p.pdfVersion
      for (const [path, source] of Object.entries(p.sources)) {
        const mine = this.sources.get(path)
        if (!mine || mine.content === mine.saved && !this.saves.has(path)) {
          if (mine?.version === source.version) continue
          this.sources.set(path, { content: source.content, saved: source.content, version: source.version })
          this.conflicts.delete(path)
          this.edits++
        }
        // Files with unsaved edits are left alone; saving them detects a real conflict.
      }
      for (const [path, mine] of this.sources) {
        if (!p.sources[path] && mine.content === mine.saved) { this.sources.delete(path); this.edits++ }
      }
      if (this.current && !this.files.some(f => f.path === this.current) && !this.sources.has(this.current)) this.current = this.config.mainFile
      this.loaded = true
      this.loadError = ''
    } catch (e) {
      if (this.loaded) report(e)
      else this.loadError = (e as Error).message
    }
    this.changed()
  }

  content = (path: string) => this.sources.get(path)?.content
  isDirty = (path: string) => { const s = this.sources.get(path); return !!s && s.content !== s.saved }

  open(path: string, line?: number) {
    if (!path) return
    if (this.current && this.current !== path) void this.save(this.current)
    this.current = path
    if (line) this.jump = { path, line, n: ++this.count }
    this.changed()
  }

  edit(path: string, content: string) {
    const s = this.sources.get(path)
    if (!s || s.content === content) return
    s.content = content
    this.edits++
    clearTimeout(this.timers.get(path))
    if (!this.conflicts.has(path)) this.timers.set(path, setTimeout(() => void this.save(path), 600))
    this.changed()
  }

  /** Saves one after another per file, so an older save never lands on a newer one. */
  save(path: string): Promise<void> {
    clearTimeout(this.timers.get(path))
    const run = async () => {
      const s = this.sources.get(path)
      if (!s || s.content === s.saved || this.conflicts.has(path)) return
      const content = s.content
      try {
        const { version } = await this.api.save(path, content, s.version)
        s.saved = content
        s.version = version
        this.savesDone++
        if (settings.value.autoCompile) this.compileSoon()
      } catch (e) {
        if (e instanceof ApiError && e.status === 409) this.conflicts.add(path)
        else {
          report(e)
          this.timers.set(path, setTimeout(() => void this.save(path), 5000))
        }
      }
      this.changed()
    }
    const next = (this.saves.get(path) ?? Promise.resolve()).then(run)
    this.saves.set(path, next)
    void next.then(() => { if (this.saves.get(path) === next) this.saves.delete(path) })
    return next
  }
  saveAll = () => Promise.all([...this.sources.keys()].filter(this.isDirty).map(p => this.save(p)))

  async resolveConflict(path: string, keep: 'mine' | 'theirs') {
    const mine = this.sources.get(path)
    if (!mine) return
    try {
      const theirs = (await this.api.open()).sources[path]
      this.conflicts.delete(path)
      if (keep === 'theirs') {
        if (theirs) this.sources.set(path, { content: theirs.content, saved: theirs.content, version: theirs.version })
        else this.sources.delete(path)
        this.edits++
      } else if (theirs) {
        mine.saved = theirs.content
        mine.version = theirs.version
        await this.save(path)
      } else {
        await this.api.upload(path, new File([mine.content], 'file'))
        this.sources.delete(path)
      }
      await this.refresh()
    } catch (e) { report(e) }
  }

  /** Runs a change to the file list and shows the result. */
  async change(action: () => Promise<unknown>): Promise<boolean> {
    try {
      await this.saveAll()
      await action()
      return true
    } catch (e) {
      report(e)
      return false
    } finally {
      await this.refresh()
    }
  }

  async move(from: string, to: string) {
    const current = this.current
    const moved = await this.change(() => this.api.move(from, to))
    if (!moved) return
    if (current === from || current.startsWith(from + '/')) this.open(to + current.slice(from.length))
    const main = this.config.mainFile
    if (main === from || main.startsWith(from + '/')) await this.setConfig({ mainFile: to + main.slice(from.length) })
  }

  async setConfig(change: Partial<ProjectConfig>) {
    try { this.config = await this.api.saveConfig({ ...this.config, ...change }) } catch (e) { report(e) }
    this.edits++
    this.changed()
    if (settings.value.autoCompile) this.compileSoon()
  }

  private compileSoon() {
    clearTimeout(this.compileTimer)
    this.compileTimer = setTimeout(() => void this.compile(), 700)
  }

  async compile() {
    clearTimeout(this.compileTimer)
    if (this.compiling) { this.again = true; return }
    this.compiling = true
    this.changed()
    try {
      await this.saveAll()
      const result = await this.api.compile()
      this.pdfVersion = result.pdfVersion
      if (result.status !== 'stopped' || result.issues.length) this.result = result
    } catch (e) { report(e) }
    this.compiling = false
    this.changed()
    if (this.again) { this.again = false; void this.compile() }
  }
  async stop() { this.again = false; await this.api.stop().catch(report) }

  async showInPdf(path = this.current, line = this.cursorLine) {
    try {
      const { box } = await this.api.toPdf(path, line)
      if (!box) return notices.show('This line has no matching place in the PDF. Compile first, or try a line with text.')
      this.highlight = { box, n: ++this.count }
      this.changed()
    } catch (e) { report(e) }
  }
  async showInSource(page: number, x: number, y: number) {
    try {
      const { place } = await this.api.toSource(page, x, y)
      if (place && this.sources.has(place.path)) this.open(place.path, place.line)
      else notices.show('This part of the PDF does not come from a file in the project.')
    } catch (e) { report(e) }
  }

  private get derived() {
    if (this.cache.edits !== this.edits) this.cache = { edits: this.edits }
    return this.cache
  }
  private texts = () => new Map([...this.sources].map(([p, s]) => [p, s.content]))

  get outline(): Heading[] { return (this.derived.outline ??= outline(this.texts(), this.config.mainFile)) }

  get library(): Library {
    const cache = this.derived
    if (cache.library) return cache.library
    const entries = [...this.sources].filter(([p]) => /\.bib$/i.test(p)).flatMap(([path, s]) => parseBib(s.content).map(e => ({ ...e, path })))
    const index = indexSources([...this.sources].map(([p, s]) => [p, s.content]))
    const uses = new Map<string, number>()
    for (const c of index.citations) uses.set(c.name, (uses.get(c.name) ?? 0) + 1)
    const known = new Set([...entries.flatMap(e => [e.key, ...(e.fields.ids ?? '').split(',').map(s => s.trim())]), ...index.bibitems])
    const missing = new Map<string, { key: string; path: string; line: number }>()
    for (const c of index.citations) if (!known.has(c.name) && !missing.has(c.name)) missing.set(c.name, { key: c.name, path: c.path, line: c.line })
    // Entries can be used without a citation when another entry points at them.
    const linked = new Set(entries.flatMap(e => [e.fields.crossref, e.fields.xdata, e.fields.xref].filter(Boolean)))
    return (cache.library = {
      entries, index, uses,
      missing: [...missing.values()],
      unused: index.citesAll ? [] : entries.filter(e => !uses.has(e.key) && !linked.has(e.key) && !(e.fields.ids ?? '').split(',').some(id => uses.has(id.trim()))),
      duplicates: findDuplicates(entries),
    })
  }
}
