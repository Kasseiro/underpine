import { useSyncExternalStore } from 'react'
import { findDuplicates, parseBib, type BibEntry } from '../shared/bibtex.ts'
import { chapterOf, includes, indexSources, outline, type Heading, type ProjectIndex } from '../shared/latex.ts'
import { matchCitations } from '../shared/references.ts'
import type { CompileResult, FileEntry, OpenedProject, OpenView, PdfBox, ProjectConfig, ProjectEvent, Settings, Source } from '../shared/types.ts'
import { api, ApiError, listen, projectApi } from './api.ts'

/** Minimal observable: components re-render when `changed` is called. */
export class Observable {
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
    setTimeout(() => this.close(id), error ? 10_000 : 6000)
  }
  close(id: number) { this.list = this.list.filter(n => n.id !== id); this.changed() }
}
export const notices = new Notices()
export const report = (e: unknown) => notices.show(e instanceof Error ? e.message : String(e), true)

class SettingsStore extends Observable {
  value!: Settings
  private pending: Partial<Settings> = {}
  private timer?: ReturnType<typeof setTimeout>
  async load() { this.value = await api.settings(); this.changed() }
  /** Only the changed settings are sent, so two open tabs do not undo each other. */
  set(change: Partial<Settings>) {
    this.value = { ...this.value, ...change }
    this.pending = { ...this.pending, ...change }
    this.changed()
    clearTimeout(this.timer)
    this.timer = setTimeout(() => {
      const sent = this.pending
      this.pending = {}
      void api.saveSettings(sent).catch(report)
    }, 300)
  }
}
export const settings = new SettingsStore()

/** Text as the editor holds it: always \n. The file's own line ending is put back when saving. */
interface OpenSource { content: string; saved: string; version: string; eol: string }
const opened = ({ content, version }: Source): OpenSource => {
  const text = content.replace(/\r\n?/g, '\n')
  return { content: text, saved: text, version, eol: content.includes('\r\n') ? '\r\n' : '\n' }
}
const toDisk = (s: OpenSource, content: string) => (s.eol === '\n' ? content : content.replace(/\n/g, s.eol))

export interface LibraryEntry extends BibEntry { path: string }

export interface Library {
  entries: LibraryEntry[]
  index: ProjectIndex
  uses: Map<string, number>
  missing: { key: string; path: string; line: number }[]
  unused: LibraryEntry[]
  duplicates: LibraryEntry[][]
}

/** Works out references, labels and headings, redoing only what an edit touched. */
class Analysis {
  private bibs = new Map<string, { content: string; entries: LibraryEntry[] }>()
  private indexes = new Map<string, { content: string; index: ProjectIndex }>()
  private entries: LibraryEntry[] = []
  private duplicates: LibraryEntry[][] = []

  library(sources: Map<string, OpenSource>): Library {
    let bibsChanged = false
    for (const path of this.bibs.keys()) if (!sources.has(path)) { this.bibs.delete(path); bibsChanged = true }
    for (const path of this.indexes.keys()) if (!sources.has(path)) this.indexes.delete(path)
    const index: ProjectIndex = { labels: [], citations: [], bibitems: new Set(), citesAll: false, bibFiles: [] }
    for (const [path, { content }] of sources) {
      if (/\.bib$/i.test(path)) {
        if (this.bibs.get(path)?.content === content) continue
        this.bibs.set(path, { content, entries: parseBib(content).map(e => ({ ...e, path })) })
        bibsChanged = true
        continue
      }
      let known = this.indexes.get(path)
      if (known?.content !== content) this.indexes.set(path, (known = { content, index: indexSources([[path, content]]) }))
      const one = known!.index
      index.labels.push(...one.labels)
      index.citations.push(...one.citations)
      index.bibFiles.push(...one.bibFiles)
      for (const key of one.bibitems) index.bibitems.add(key)
      index.citesAll ||= one.citesAll
    }
    if (bibsChanged) {
      this.entries = [...this.bibs.values()].flatMap(b => b.entries)
      this.duplicates = findDuplicates(this.entries)
    }
    const { entries, duplicates } = this
    return { entries, index, duplicates, ...matchCitations(index, entries) }
  }
}

const isWithin = (path: string, folder: string) => path === folder || path.startsWith(folder + '/')

/** Projects whose edits are not on disk yet. They outlive their page so nothing is lost. */
const unsaved = new Map<string, ProjectStore>()
window.addEventListener('beforeunload', e => {
  for (const store of [...unsaved.values()]) if (store.dirtyPaths().length) { void store.saveAll(); e.preventDefault() }
})
export const projectStore = (name: string) => unsaved.get(name) ?? new ProjectStore(name)

export class ProjectStore extends Observable {
  readonly name: string
  readonly api
  files: FileEntry[] = []
  sources = new Map<string, OpenSource>()
  config: ProjectConfig = { mainFile: '', engine: 'pdflatex' }
  trusted = false
  claude: OpenedProject['claude'] = { start: '', files: [] }
  current = ''
  loaded = false
  loadError = ''
  conflicts = new Set<string>()
  private editedAt = 0
  /** Set once TeX is known to be installed. */
  canCompile = false
  chapterOnly = false
  compiling = false
  result: CompileResult | null = null
  /** Whether the errors in the result come from the compile that is running. */
  errorsKnown = false
  pdfVersion: string | null = null
  /** Set to move the cursor; the number makes repeated jumps to one place count. */
  jump: { path: string; line: number; n: number } | null = null
  highlight: { box: PdfBox; n: number } | null = null
  /** Puts what `make` returns at the cursor of the file in view, or nothing if that is null. Set by the editor. */
  insertAtCursor: ((make: (text: string, at: number) => string | null) => boolean) | null = null
  /** Set to open a page of the LaTeX guide. */
  guidePage: { id: string; n: number } | null = null
  /** Renames so far, for whoever keeps something per path. */
  moves: { from: string; to: string }[] = []
  /** Kept apart from the store so that moving the cursor does not redraw everything. */
  cursor = Object.assign(new Observable(), { line: 1 })

  private active = false
  private timers = new Map<string, ReturnType<typeof setTimeout>>()
  private unsavedSince = new Map<string, number>()
  private saves = new Map<string, Promise<void>>()
  private moving: Promise<unknown> = Promise.resolve()
  private compileTimer?: ReturnType<typeof setTimeout>
  private again = false
  private savesDone = 0
  private count = 0
  private analysis = new Analysis()
  private edits = 0
  private compiledEdits = 0
  private compiledAt = 0
  private cache: { edits: number; library?: Library; outline?: Heading[]; packageSources?: string } = { edits: -1 }

  constructor(name: string) {
    super()
    this.name = name
    this.api = projectApi(name)
  }

  start() {
    this.active = true
    void this.refresh().then(() => {
      if (!this.current) this.open(this.config.mainFile || [...this.sources.keys()][0] || '')
      // The files may have changed since the last PDF. If not, this takes no time and brings back the list of problems.
      if (settings.value.autoCompile) this.compileSoon(0)
    })
    const stopListening = listen(this.api.eventsUrl, data => {
      const event = JSON.parse(data) as ProjectEvent
      if (event.type === 'changed') void this.follow(800)
      else if (event.type === 'show') void this.refresh().then(() => {
        // Moving the cursor away from someone who is typing would put their words in the wrong place.
        if (Date.now() - this.editedAt < 3000) return notices.show(`Claude wants to show you ${event.path}, line ${event.line}.`)
        this.open(event.path, event.line)
        void this.showInPdf(event.line, true)
      })
      else if (event.type === 'compiled') { this.result = event.result; this.pdfVersion = event.result.pdfVersion; this.changed() }
      // The first pass is worth showing while later ones settle the references.
      else if (this.compiling) {
        this.pdfVersion = event.version
        const old = this.result ?? { status: 'ok', issues: [], log: '', seconds: 0, pdfVersion: null }
        this.errorsKnown = !!event.errors
        if (event.errors) this.result = { ...old, issues: [...event.errors, ...old.issues.filter(i => i.level !== 'error')] }
        this.changed()
      }
    }, () => void this.follow(800))
    return () => {
      this.active = false
      stopListening()
      clearTimeout(this.compileTimer)
      void this.saveAll().then(() => {
        const [path] = this.dirtyPaths()
        if (path && !this.active) notices.show(`${path} in ${this.name} has edits that are not saved. Open the project again to keep them.`, true)
      })
    }
  }

  dirtyPaths = () => [...this.sources.keys()].filter(this.isDirty)
  isDirty = (path: string) => { const s = this.sources.get(path); return !!s && s.content !== s.saved }
  content = (path: string) => this.sources.get(path)?.content
  private noteUnsaved() { if (this.dirtyPaths().length) unsaved.set(this.name, this); else unsaved.delete(this.name) }

  /** Refreshes, and compiles if that brought anything new. */
  private async follow(delay?: number) {
    if (await this.refresh() && settings.value.autoCompile) this.compileSoon(delay)
  }

  /** Takes over what is on disk, except where there are unsaved edits. Says whether anything changed. */
  async refresh(): Promise<boolean> {
    let outside = false
    try {
      await this.moving
      let p, before
      // A save that finished while we were reading makes the answer out of date, so read again.
      do {
        before = this.savesDone
        p = await this.api.open(Object.fromEntries([...this.sources].map(([path, s]) => [path, s.version])))
      } while (before !== this.savesDone)
      if (p.config.mainFile !== this.config.mainFile) this.result = null
      const listed = (files: FileEntry[]) => files.map(f => `${f.path}:${f.modified}`).join('\n')
      const same = listed(p.files) === listed(this.files)
      if (!same) this.edits++
      // A trusted document may write files of its own, and compiling because of those would never end.
      const own = this.trusted && (this.compiling || Date.now() - this.compiledAt < 2000)
      outside = this.loaded && !same && !own
      if (!this.loaded) this.chapterOnly = p.chapterOnly
      this.files = p.files
      this.config = p.config
      this.trusted = p.trusted
      this.claude = p.claude
      if (!this.compiling) this.pdfVersion = p.pdfVersion
      for (const [path, source] of Object.entries(p.sources)) {
        const mine = this.sources.get(path)
        // Files with unsaved edits are left alone; saving them detects a real conflict.
        if (mine && (this.isDirty(path) || this.saves.has(path))) continue
        this.sources.set(path, opened(source))
        this.conflicts.delete(path)
        this.edits++
        outside = this.loaded
      }
      const present = new Set([...Object.keys(p.sources), ...p.unchanged])
      for (const path of [...this.sources.keys()]) if (!present.has(path) && !this.isDirty(path)) { this.sources.delete(path); this.edits++ }
      if (this.current && !this.files.some(f => f.path === this.current) && !this.sources.has(this.current)) this.current = this.config.mainFile
      this.loaded = true
      this.loadError = ''
    } catch (e) {
      if (this.loaded) report(e)
      else this.loadError = (e as Error).message
    }
    this.changed()
    return outside
  }

  open(path: string, line?: number) {
    if (!path) return
    if (this.current && this.current !== path) void this.save(this.current)
    this.current = path
    if (line) this.jump = { path, line, n: ++this.count }
    this.changed()
  }

  showGuide(id: string) { this.guidePage = { id, n: ++this.count }; this.changed() }

  edit(path: string, content: string) {
    const s = this.sources.get(path)
    if (!s || s.content === content) return
    s.content = content
    this.editedAt = Date.now()
    this.edits++
    this.noteUnsaved()
    clearTimeout(this.timers.get(path))
    // Someone who types without a pause still gets saved, and sees the PDF follow.
    if (!this.unsavedSince.has(path)) this.unsavedSince.set(path, this.editedAt)
    const wait = Math.max(0, Math.min(400, this.unsavedSince.get(path)! + 2000 - this.editedAt))
    if (!this.conflicts.has(path)) this.timers.set(path, setTimeout(() => void this.save(path), wait))
    this.changed()
  }

  /** Saves one after another per file, so an older save never lands on a newer one. */
  save(path: string): Promise<void> {
    clearTimeout(this.timers.get(path))
    this.unsavedSince.delete(path)
    const run = async () => {
      await this.moving
      const s = this.sources.get(path)
      if (!s || s.content === s.saved || this.conflicts.has(path)) return
      const content = s.content
      try {
        const { version } = await this.api.save(path, toDisk(s, content), s.version)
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
      this.noteUnsaved()
      this.changed()
    }
    const next = (this.saves.get(path) ?? Promise.resolve()).then(run)
    this.saves.set(path, next)
    void next.then(() => { if (this.saves.get(path) === next) this.saves.delete(path) })
    return next
  }
  saveAll = () => Promise.all(this.dirtyPaths().map(p => this.save(p)))

  async resolveConflict(path: string, keep: 'mine' | 'theirs') {
    const mine = this.sources.get(path)
    if (!mine) return
    try {
      const theirs = (await this.api.open({})).sources[path]
      this.conflicts.delete(path)
      if (keep === 'theirs') {
        if (theirs) this.sources.set(path, opened(theirs))
        else this.sources.delete(path)
        this.edits++
      } else if (theirs) {
        const disk = opened(theirs)
        mine.saved = disk.saved
        mine.version = disk.version
        await this.save(path)
      } else {
        await this.api.upload(path, new File([toDisk(mine, mine.content)], 'file'))
        this.sources.delete(path)
      }
      this.noteUnsaved()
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
      await this.follow()
    }
  }

  async move(from: string, to: string) {
    const main = this.config.mainFile
    const moved = await this.change(() => {
      // Saves wait for this, and edits typed meanwhile follow the file to its new name.
      const work = this.api.move(from, to).then(() => this.rename(from, to))
      this.moving = work.catch(() => {})
      return work
    })
    if (moved && isWithin(main, from)) await this.setConfig({ mainFile: to + main.slice(from.length) })
  }

  private rename(from: string, to: string) {
    const renamed = (path: string) => (isWithin(path, from) ? to + path.slice(from.length) : path)
    const waiting = [...this.timers].filter(([p]) => isWithin(p, from))
    for (const [path, timer] of waiting) { clearTimeout(timer); this.timers.delete(path) }
    this.sources = new Map([...this.sources].map(([p, s]) => [renamed(p), s]))
    this.conflicts = new Set([...this.conflicts].map(renamed))
    this.current = renamed(this.current)
    this.moves = [...this.moves, { from, to }]
    this.edits++
    this.changed()
    for (const path of this.dirtyPaths()) if (isWithin(path, to)) this.timers.set(path, setTimeout(() => void this.save(path), 400))
  }

  async setConfig(change: Partial<ProjectConfig>) {
    try { await this.api.saveConfig({ ...this.config, ...change }) } catch (e) { report(e) }
    await this.refresh()
    if (settings.value.autoCompile) this.compileSoon()
  }
  async setTrusted(trusted: boolean) {
    try { await this.api.trust(trusted) } catch (e) { report(e) }
    await this.refresh()
  }
  setChapterOnly(on: boolean) { this.chapterOnly = on; this.changed(); void this.compile() }

  get ready() { return this.canCompile && !!this.config.mainFile }
  /** Only a document split with \include can be compiled one chapter at a time. */
  get hasChapters() { return includes(this.content(this.config.mainFile) ?? '').length > 1 }

  private compileSoon(delay = 150) {
    clearTimeout(this.compileTimer)
    if (this.active && this.ready) this.compileTimer = setTimeout(() => void this.compile(), delay)
  }

  async compile(onlyIfChanged = false) {
    clearTimeout(this.compileTimer)
    if (!this.ready) return
    if (this.compiling) {
      if (onlyIfChanged && this.edits === this.compiledEdits) return
      // Newer edits matter more than settling the references of older ones.
      if (!this.again) void this.api.stop('after pass').catch(() => {})
      this.again = true
      return
    }
    this.compiling = true
    this.errorsKnown = false
    this.compiledEdits = this.edits
    this.changed()
    try {
      await this.saveAll()
      // Saving asks for a compile of its own, which this one already covers.
      clearTimeout(this.compileTimer)
      const chapter = this.chapterOnly && this.pdfVersion ? chapterOf(this.texts(), this.config.mainFile, this.current) : null
      const result = await this.api.compile(chapter)
      this.pdfVersion = result.pdfVersion
      if (result.status !== 'stopped' || result.issues.length) this.result = result
    } catch (e) { report(e) }
    this.compiling = false
    this.compiledAt = Date.now()
    this.changed()
    if (this.again) { this.again = false; if (this.active) void this.compile() }
  }
  async stop() { this.again = false; await this.api.stop('now').catch(report) }

  private viewTimer?: ReturnType<typeof setTimeout>
  /** Keeps the server told what is selected, so that Claude Code can be asked about it. */
  noteView(read: () => Pick<OpenView, 'path' | 'fromLine' | 'toLine' | 'text'> | null) {
    clearTimeout(this.viewTimer)
    this.viewTimer = setTimeout(() => {
      const v = this.active ? read() : null
      if (v) void this.api.view({ ...v, text: v.text.slice(0, 20_000), cut: v.text.length > 20_000, unsaved: this.isDirty(v.path) }).catch(() => {})
    }, 250)
  }

  async showInPdf(line = this.cursor.line, quiet = false) {
    try {
      const { box } = await this.api.toPdf(this.current, line)
      if (!box && quiet) return
      if (!box) return notices.show('This line has no matching place in the PDF. Compile first, or try a line with text.')
      this.highlight = { box, n: ++this.count }
      this.changed()
    } catch (e) { report(e) }
  }
  async showInSource(page: number, x: number, y: number) {
    try {
      const { place } = await this.api.toSource(page, x, y)
      const lines = place && this.content(place.path)?.split('\n')
      if (place && lines) {
        // TeX notes a paragraph's last line as the blank one that ends it.
        let line = place.line
        while (line > 1 && !lines[line - 1]?.trim()) line--
        this.open(place.path, line)
      }
      else notices.show('This part of the PDF does not come from a file in the project.')
    } catch (e) { report(e) }
  }

  /** Changes only when a file that can load packages does: the text before \begin{document}, or a style. */
  get packageSources(): string {
    return (this.derived.packageSources ??= [this.config.mainFile, ...[...this.sources].filter(([p]) => /\.(tex|ltx|sty|cls)$/i.test(p)).map(([p, s]) => `${p}\0${s.content.split('\\begin{document}', 1)[0]}`)].join('\0'))
  }
  private texts = () => new Map([...this.sources].map(([p, s]) => [p, s.content]))
  private get derived() {
    if (this.cache.edits !== this.edits) this.cache = { edits: this.edits }
    return this.cache
  }
  get outline(): Heading[] { return (this.derived.outline ??= outline(this.texts(), this.config.mainFile)) }
  get library(): Library { return (this.derived.library ??= this.analysis.library(this.sources)) }
}
