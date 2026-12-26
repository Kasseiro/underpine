import { ChevronDown, Download, LocateFixed, Minus, Plus, Square } from 'lucide-react'
import * as pdfjs from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import 'pdfjs-dist/web/pdf_viewer.css'
import { useEffect, useRef, useState } from 'react'
import { objectUrl } from './api.ts'
import { keyHeader } from './key.ts'
import { Problems } from './Problems.tsx'
import { report, settings, useStore, type ProjectStore } from './store.ts'
import { tour } from './Tour.tsx'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl
type Viewer = import('pdfjs-dist/web/pdf_viewer.mjs').PDFViewer

export function PdfView({ store }: { store: ProjectStore }) {
  const { autoCompile: live } = useStore(settings).value
  useStore(store)
  const container = useRef<HTMLDivElement>(null)
  const viewer = useRef<Viewer>(null)
  const [ready, setReady] = useState(false)
  const [page, setPage] = useState({ now: 1, of: 0 })
  const [scale, setScale] = useState(1)
  const [ownProblems, setShowProblems] = useState(false)
  const { stage } = useStore(tour)
  const showProblems = ownProblems || !!stage?.problems
  const hadErrors = useRef(false)
  /** Where to scroll once the pages exist; kept while a newer PDF replaces one still loading. */
  const wanted = useRef<{ top: number; left: number; scale: string } | null>(null)
  const { result, pdfVersion, compiling } = store
  const count = (level: string) => result?.issues.filter(i => i.level === level).length ?? 0
  const errors = count('error')
  const warnings = count('warning')
  const waiting = compiling && !(errors && store.errorsKnown)

  useEffect(() => {
    let live = true
    let observer: ResizeObserver | undefined
    const box = container.current!
    void (async () => {
      // The viewer module reads the library from this global.
      Object.assign(globalThis, { pdfjsLib: pdfjs })
      const { EventBus, PDFLinkService, PDFViewer } = await import('pdfjs-dist/web/pdf_viewer.mjs')
      if (!live) return
      const eventBus = new EventBus()
      const linkService = new PDFLinkService({ eventBus, externalLinkTarget: 2 })
      const v = new PDFViewer({ container: box, eventBus, linkService, removePageBorders: true })
      linkService.setViewer(v)
      eventBus.on('pagechanging', (e: { pageNumber: number }) => setPage({ now: e.pageNumber, of: v.pagesCount }))
      eventBus.on('scalechanging', (e: { scale: number }) => setScale(e.scale))
      viewer.current = v
      observer = new ResizeObserver(() => { if (v.pdfDocument && isNaN(Number(v.currentScaleValue))) v.currentScaleValue = v.currentScaleValue })
      observer.observe(box)
      setReady(true)
    })().catch(report)
    return () => { live = false; observer?.disconnect(); void viewer.current?.pdfDocument?.loadingTask.destroy(); viewer.current = null }
  }, [])

  // Loads each new PDF at the place where the reader was.
  useEffect(() => {
    const v = viewer.current
    if (!ready || !v) return
    const box = container.current!
    if (!pdfVersion) {
      const old = v.pdfDocument
      if (old) { v.setDocument(null as never); v.linkService.setDocument(null); void old.loadingTask.destroy() }
      wanted.current = null
      setPage({ now: 1, of: 0 })
      return
    }
    const task = pdfjs.getDocument({ url: `${store.api.pdfUrl}?v=${pdfVersion}`, httpHeaders: keyHeader() })
    let live = true
    let used = false
    task.promise.then(async pdf => {
      if (!live) return
      const old = v.pdfDocument
      wanted.current ??= { top: box.scrollTop, left: box.scrollLeft, scale: old ? v.currentScaleValue : 'page-width' }
      used = true
      v.setDocument(pdf)
      v.linkService.setDocument(pdf)
      void old?.loadingTask.destroy()
      await v.firstPagePromise
      if (!live) return
      v.currentScaleValue = wanted.current.scale
      setPage({ now: 1, of: pdf.numPages })
      await v.pagesPromise
      if (!live) return
      box.scrollTo(wanted.current.left, wanted.current.top)
      wanted.current = null
    }).catch(e => { if (live) report(e) })
    return () => { live = false; if (!used) void task.destroy() }
  }, [ready, pdfVersion])

  useEffect(() => {
    if (!result) return
    // Opens once when errors appear, and then stays the way the reader leaves it.
    if (errors && !hadErrors.current) setShowProblems(true)
    hadErrors.current = errors > 0
  }, [result])

  useEffect(() => {
    const v = viewer.current
    if (!store.highlight || !v?.pdfDocument) return
    const { box } = store.highlight
    const view = v.getPageView(box.page - 1)
    if (!view) return
    const s = view.viewport.scale
    const mark = document.createElement('div')
    mark.className = 'pdf-mark'
    Object.assign(mark.style, { left: `${box.x * s - 4}px`, top: `${box.y * s - 3}px`, width: `${box.width * s + 8}px`, height: `${Math.max(box.height * s, 8) + 6}px` })
    view.div.append(mark)
    const c = container.current!
    c.scrollTo({ top: view.div.offsetTop + box.y * s - c.clientHeight / 3 })
    const timer = setTimeout(() => mark.remove(), 2000)
    return () => { clearTimeout(timer); mark.remove() }
  }, [store.highlight])

  const findSource = (e: React.MouseEvent) => {
    const div = (e.target as HTMLElement).closest<HTMLElement>('.page')
    const view = div && viewer.current?.getPageView(Number(div.dataset.pageNumber) - 1)
    if (!div || !view) return
    const r = div.getBoundingClientRect()
    window.getSelection()?.removeAllRanges()
    void store.showInSource(Number(div.dataset.pageNumber), (e.clientX - r.left - div.clientLeft) / view.viewport.scale, (e.clientY - r.top - div.clientTop) / view.viewport.scale)
  }

  const download = async () => {
    try {
      const url = await objectUrl(store.api.pdfUrl)
      Object.assign(document.createElement('a'), { href: url, download: `${store.name}.pdf` }).click()
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
    } catch (e) { report(e) }
  }

  /** For the keyboard, where double-clicking is not possible. */
  const findSourceOfView = () => {
    const v = viewer.current
    const view = v?.getPageView(v.currentPageNumber - 1)
    if (!view) return
    const c = container.current!
    const middle = c.scrollTop + c.clientHeight / 3 - view.div.offsetTop
    void store.showInSource(view.id, view.viewport.width / view.viewport.scale / 2, Math.max(0, middle / view.viewport.scale))
  }

  const summary = [errors && `${errors} ${errors === 1 ? 'error' : 'errors'}`, warnings && `${warnings} ${warnings === 1 ? 'warning' : 'warnings'}`].filter(Boolean).join(', ') || (result ? 'No problems' : 'Log')
  return (
    <section className="pane preview" aria-label="PDF preview">
      <div className="bar">
        {compiling
          ? <button className="button" onClick={() => void store.stop()}><Square size={14} /> Stop</button>
          : <button className="button primary" disabled={!store.ready} title="Compile (Ctrl+Enter)" onClick={() => void store.compile()}>Compile</button>}
        <button className="button quiet" aria-expanded={showProblems} onClick={() => setShowProblems(!showProblems)}>
          <span role="status" className={errors && !waiting ? 'bad' : ''}>{waiting ? 'Compiling…' : summary}</span>
          <ChevronDown size={14} className={showProblems ? 'turned' : ''} />
        </button>
        <label className="check" title="Compile after every change. When this is off, press Ctrl+S or Compile."><input type="checkbox" checked={live} onChange={e => { settings.set({ autoCompile: e.target.checked }); if (e.target.checked) void store.compile() }} /> Live</label>
        {store.hasChapters && <label className="check" title="Much faster in long documents. Other chapters are left out of the PDF until you turn this off."><input type="checkbox" checked={store.chapterOnly} onChange={e => store.setChapterOnly(e.target.checked)} /> This chapter only</label>}
        <span className="space" />
        {pdfVersion && <>
          <button className="icon" aria-label="Show this place in the source" title="Show this place in the source (or double-click the PDF)" onClick={findSourceOfView}><LocateFixed size={16} /></button>
          <span className="count">{page.now} / {page.of}</span>
          <button className="icon" aria-label="Zoom out" title="Zoom out" onClick={() => viewer.current?.decreaseScale()}><Minus size={16} /></button>
          <button className="zoom" title="Fit to width" onClick={() => { viewer.current!.currentScaleValue = 'page-width' }}>{Math.round(scale * 100)}%</button>
          <button className="icon" aria-label="Zoom in" title="Zoom in" onClick={() => viewer.current?.increaseScale()}><Plus size={16} /></button>
          <button className="icon" aria-label="Download PDF" title="Download PDF" onClick={() => void download()}><Download size={16} /></button>
        </>}
      </div>
      {showProblems && <Problems store={store} />}
      {result?.status === 'failed' && pdfVersion && !compiling && <p className="stale">This is the last PDF that worked. Fix the errors to update it.</p>}
      <div className="pdf-area">
        <div className="pdf-scroll" ref={container} tabIndex={0} onDoubleClick={findSource}><div className="pdfViewer" /></div>
        {!pdfVersion && <p className="empty">{compiling ? 'Making the PDF…' : result?.status === 'failed' ? 'No PDF was made. The errors above say why.' : 'Compile to see the PDF here.'}</p>}
      </div>
    </section>
  )
}
