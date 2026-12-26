import { ChevronDown, Download, Minus, Plus, Square } from 'lucide-react'
import * as pdfjs from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import 'pdfjs-dist/web/pdf_viewer.css'
import { useEffect, useRef, useState } from 'react'
import { Problems } from './Problems.tsx'
import { report, useStore, type ProjectStore } from './store.ts'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl
type Viewer = import('pdfjs-dist/web/pdf_viewer.mjs').PDFViewer

export function PdfView({ store, canCompile }: { store: ProjectStore; canCompile: boolean }) {
  useStore(store)
  const container = useRef<HTMLDivElement>(null)
  const viewer = useRef<Viewer>(null)
  const [ready, setReady] = useState(false)
  const [page, setPage] = useState({ now: 1, of: 0 })
  const [scale, setScale] = useState(1)
  const [showProblems, setShowProblems] = useState(false)
  const { result, pdfVersion, compiling } = store
  const count = (level: string) => result?.issues.filter(i => i.level === level).length ?? 0
  const errors = count('error')
  const warnings = count('warning')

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
    if (!ready || !v || !pdfVersion) return
    const task = pdfjs.getDocument({ url: `${store.api.pdfUrl}?v=${pdfVersion}` })
    let live = true
    task.promise.then(async pdf => {
      if (!live) return
      const box = container.current!
      const old = v.pdfDocument
      const at = { top: box.scrollTop, left: box.scrollLeft, scale: old ? v.currentScaleValue : 'page-width' }
      v.setDocument(pdf)
      v.linkService.setDocument(pdf)
      await v.firstPagePromise
      if (!live) return
      v.currentScaleValue = at.scale
      setPage({ now: 1, of: pdf.numPages })
      await v.pagesPromise
      if (!live) return
      box.scrollTo(at.left, at.top)
      void old?.loadingTask.destroy()
    }).catch(e => { if (live) report(e) })
    return () => { live = false; if (viewer.current?.pdfDocument?.loadingTask !== task) void task.destroy() }
  }, [ready, pdfVersion])

  useEffect(() => { if (result && errors) setShowProblems(true) }, [result])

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

  const summary = [errors && `${errors} ${errors === 1 ? 'error' : 'errors'}`, warnings && `${warnings} ${warnings === 1 ? 'warning' : 'warnings'}`].filter(Boolean).join(', ') || (result ? 'No problems' : 'Log')
  return (
    <section className="pane preview" aria-label="PDF preview">
      <div className="bar">
        {compiling
          ? <button className="button" onClick={() => void store.stop()}><Square size={14} /> Stop</button>
          : <button className="button primary" disabled={!canCompile} title="Compile (Ctrl+Enter)" onClick={() => void store.compile()}>Compile</button>}
        <button className="button quiet" aria-expanded={showProblems} onClick={() => setShowProblems(!showProblems)}>
          <span role="status" className={errors && !compiling ? 'bad' : ''}>{compiling ? 'Compiling…' : summary}</span>
          <ChevronDown size={14} className={showProblems ? 'turned' : ''} />
        </button>
        <span className="space" />
        {pdfVersion && <>
          <span className="count">{page.now} / {page.of}</span>
          <button className="icon" aria-label="Zoom out" title="Zoom out" onClick={() => viewer.current?.decreaseScale()}><Minus size={16} /></button>
          <button className="zoom" title="Fit to width" onClick={() => { viewer.current!.currentScaleValue = 'page-width' }}>{Math.round(scale * 100)}%</button>
          <button className="icon" aria-label="Zoom in" title="Zoom in" onClick={() => viewer.current?.increaseScale()}><Plus size={16} /></button>
          <a className="icon" aria-label="Download PDF" title="Download PDF" href={`${store.api.pdfUrl}?download=1`}><Download size={16} /></a>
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
