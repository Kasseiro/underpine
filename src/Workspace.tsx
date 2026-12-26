import { ArrowLeft, BookMarked, BookOpenText, Columns2, Files as FilesIcon, FileText, LocateFixed, PanelRight, Search as SearchIcon, Settings as Gear } from 'lucide-react'
import { lazy, Suspense, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { countWords } from '../shared/latex.ts'
import { isImageFile, type Status } from '../shared/types.ts'
import { objectUrl } from './api.ts'
import { ClaudeCode } from './ClaudeCode.tsx'
import { Editor, isTeX } from './Editor.tsx'
import { Files, Outline } from './Files.tsx'
import { SetupNotice } from './Home.tsx'
import { PdfView } from './PdfView.tsx'
import { References } from './References.tsx'
import { Search } from './Search.tsx'
import { SettingsPanel } from './SettingsPanel.tsx'
import { projectStore, report, useStore } from './store.ts'
import { exampleProject } from './tourSteps.ts'
import { tour } from './Tour.tsx'

// Loaded when first opened, since its text is long. After an update an open tab may find the old file gone.
const Guide = lazy(() => import('./Guide.tsx').then(m => ({ default: m.Guide }), () => ({ default: () => <p className="note pad">The guide could not be loaded. Reload the page to try again.</p> })))

type Panel = 'files' | 'search' | 'references' | 'guide'
type Layout = 'both' | 'source' | 'pdf'
const remembered = (key: string, fallback: number) => Number(localStorage.getItem(key)) || fallback

function Divider({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (clientX: number | null, step: number) => void }) {
  return <div className="divider" role="separator" aria-orientation="vertical" aria-label={label} aria-valuenow={Math.round(value)} aria-valuemin={min} aria-valuemax={max} tabIndex={0}
    onPointerDown={e => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId) }}
    onPointerMove={e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) onChange(e.clientX, 0) }}
    onKeyDown={e => { if (e.key === 'ArrowLeft') onChange(null, -1); if (e.key === 'ArrowRight') onChange(null, 1) }} />
}

function Picture({ url, name }: { url: string; name: string }) {
  const [src, setSrc] = useState('')
  useEffect(() => {
    let made = ''
    let live = true
    objectUrl(url).then(u => { made = u; if (live) setSrc(u); else URL.revokeObjectURL(u) }, report)
    return () => { live = false; if (made) URL.revokeObjectURL(made) }
  }, [url])
  return <div className="image">{src && <img src={src} alt={name} />}</div>
}

export function Workspace({ name, status, dark }: { name: string; status: Status; dark: boolean }) {
  const store = useStore(useMemo(() => projectStore(name), [name]))
  const { stage } = useStore(tour)
  const [ownPanel, setPanel] = useState<Panel | null>('files')
  const [ownLayout, setLayout] = useState<Layout>('both')
  const panel = stage?.panel ?? ownPanel
  const layout = stage ? 'both' : ownLayout
  const [showSettings, setShowSettings] = useState(false)
  const [side, setSide] = useState(() => remembered('underpine.side', 264))
  const [split, setSplit] = useState(() => remembered('underpine.split', 50))
  const [visual, setVisual] = useState(() => localStorage.getItem('underpine.editor') === 'visual')
  const main = useRef<HTMLDivElement>(null)

  useEffect(() => { document.title = `${name} – Underpine`; store.canCompile = status.tools.latexmk; return store.start() }, [store])
  useEffect(() => {
    if (store.loadError) tour.end()
    if (!store.loaded) return
    tour.arrive('project')
    // So that there is a PDF to look at by the time the tour gets to it.
    if (tour.step && name === exampleProject && !store.pdfVersion) void store.compile()
  }, [store.loaded, store.loadError])
  useEffect(() => { if (store.guidePage) setPanel('guide') }, [store.guidePage])
  useEffect(() => { localStorage.setItem('underpine.side', String(side)); localStorage.setItem('underpine.split', String(split)) }, [side, split])
  useEffect(() => localStorage.setItem('underpine.editor', visual ? 'visual' : 'code'), [visual])
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || document.querySelector('dialog[open]')) return
      const key = e.key.toLowerCase()
      if (e.shiftKey && key === 'f') { e.preventDefault(); setPanel('search') }
      else if (!e.defaultPrevented && (key === 's' || key === 'enter')) { e.preventDefault(); void store.compile() }
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  }, [store])

  const text = store.content(store.current)
  // Going through the whole text can wait until the typed letter is on screen.
  const revision = useDeferredValue(store.snapshot())
  const words = useMemo(() => { const text = store.content(store.current); return text !== undefined && isTeX(store.current) ? countWords(text) : null }, [revision, store.current])
  const flaws = useMemo(() => store.library.missing.length + store.library.duplicates.length, [revision])

  if (store.loadError) return <div className="home"><main><section><h2>This project could not be opened</h2><p>{store.loadError}</p><a href="#/">Back to projects</a></section></main></div>
  if (!store.loaded) return null

  const tab = (id: Panel, title: string, Icon: typeof SearchIcon) => <button className="icon" aria-label={title} title={title} aria-pressed={panel === id} onClick={() => setPanel(panel === id ? null : id)}><Icon size={18} />{id === 'references' && flaws > 0 && <span className="dot" />}</button>
  const view = (id: Layout, title: string, Icon: typeof SearchIcon) => <button className="icon" aria-label={title} title={title} aria-pressed={layout === id} onClick={() => setLayout(id)}><Icon size={16} /></button>
  const [conflict] = store.conflicts

  return (
    <div className="workspace">
      <header className="top">
        <a className="icon" href="#/" aria-label="All projects" title="All projects"><ArrowLeft size={16} /></a>
        <h1>{name}</h1>
        <span className="space" />
        <ClaudeCode status={status} project={store} />
        {view('source', 'Source only', FileText)}{view('both', 'Source and PDF', Columns2)}{view('pdf', 'PDF only', PanelRight)}
        <button className="icon" aria-label="Settings" title="Settings" onClick={() => setShowSettings(true)}><Gear size={16} /></button>
      </header>
      <SetupNotice status={status} />
      {conflict && <div className="banner" role="alert">
        <p>Another program changed or deleted <strong>{conflict}</strong> while you had unsaved edits. Which version do you want to keep?</p>
        <div className="inline"><button className="button" onClick={() => void store.resolveConflict(conflict, 'theirs')}>Use the one on disk</button><button className="button primary" onClick={() => void store.resolveConflict(conflict, 'mine')}>Keep mine</button>{conflict !== store.current && <button className="link" onClick={() => store.open(conflict)}>Show my version</button>}</div>
      </div>}
      <div className="body">
        <nav aria-label="Panels">{tab('files', 'Files and outline', FilesIcon)}{tab('search', 'Search (Ctrl+Shift+F)', SearchIcon)}{tab('references', 'References', BookMarked)}{tab('guide', 'LaTeX guide', BookOpenText)}</nav>
        {panel && <>
          <aside style={{ width: panel === 'references' || panel === 'guide' ? Math.max(side, 320) : side }}>
            {panel === 'files' && <><Files store={store} /><Outline store={store} /></>}
            {panel === 'search' && <Search store={store} />}
            {panel === 'references' && <References store={store} />}
            {panel === 'guide' && <Suspense><Guide store={store} /></Suspense>}
          </aside>
          <Divider label="Side panel width" value={side} min={180} max={520} onChange={(x, step) => setSide(old => Math.min(520, Math.max(180, x === null ? old + step * 16 : x - 48)))} />
        </>}
        <div className="panes" ref={main}>
          <section className="pane source" aria-label="Source" hidden={layout === 'pdf'} style={{ flexBasis: layout === 'both' ? `${split}%` : '100%' }}>
            <div className="bar">
              <span className="path">{store.current || 'No file open'}</span>
              <span className="note" role="status">{store.isDirty(store.current) ? (store.conflicts.has(store.current) ? 'Not saved' : 'Saving…') : ''}</span>
              <span className="space" />
              {words !== null && <span className="note" title="An estimate for this file">{words.toLocaleString()} {words === 1 ? 'word' : 'words'}</span>}
              {isTeX(store.current) && <div className="switch" role="group" aria-label="Editor view">
                <button aria-pressed={!visual} title="Show the LaTeX source" onClick={() => setVisual(false)}>Code</button>
                <button aria-pressed={visual} title="Show the text as it reads" onClick={() => setVisual(true)}>Visual</button>
              </div>}
              <button className="icon" aria-label="Show this line in the PDF" title="Show this line in the PDF (Ctrl+Alt+J)" disabled={!store.pdfVersion || !status.tools.synctex} onClick={() => { if (layout === 'source') setLayout('both'); void store.showInPdf() }}><LocateFixed size={16} /></button>
            </div>
            <Editor store={store} dark={dark} visual={visual} />
            {text === undefined && store.current && (isImageFile(store.current)
              ? <Picture key={store.current} url={store.api.rawUrl(store.current)} name={store.current} />
              : <p className="empty">This file cannot be edited here. It is not UTF-8 text, it is too large, or it is a link to somewhere outside the project.</p>)}
          </section>
          {layout === 'both' && <Divider label="Source width" value={split} min={20} max={80} onChange={(x, step) => setSplit(old => {
            const r = main.current!.getBoundingClientRect()
            return Math.min(80, Math.max(20, x === null ? old + step * 2 : ((x - r.left) / r.width) * 100))
          })} />}
          <div className="holder" hidden={layout === 'source'}><PdfView store={store} /></div>
        </div>
      </div>
      {showSettings && <SettingsPanel store={store} onClose={() => setShowSettings(false)} />}
    </div>
  )
}
