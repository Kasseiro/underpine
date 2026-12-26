import { WidgetType, type EditorView } from '@codemirror/view'
import katex from 'katex'
import { objectUrl } from '../api.ts'
import { keyHeader } from '../key.ts'
import type { Context } from './context.ts'
import { readTable, scanInline, type Node } from './scan.ts'

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] {
  const dom = document.createElement(tag)
  dom.className = className
  dom.textContent = text
  return dom
}

/** Runs `action` on a plain click, without the editor moving the cursor as well. */
function onPress(dom: HTMLElement, action: (e: MouseEvent) => void) {
  dom.addEventListener('mousedown', e => {
    if (e.button !== 0) return
    e.preventDefault()
    action(e)
  })
}
function putCursor(view: EditorView, dom: HTMLElement, offset: number) {
  view.dispatch({ selection: { anchor: Math.min(view.state.doc.length, view.posAtDOM(dom) + offset) }, userEvent: 'select.pointer' })
  view.focus()
}

/** A short piece of text that stands for its source. Clicking it puts the cursor `caret` places into the source, when given. */
export class Text extends WidgetType {
  text: string
  className: string
  title: string
  caret: number | null
  constructor(text: string, className = '', title = '', caret: number | null = null) {
    super()
    this.text = text
    this.className = className
    this.title = title
    this.caret = caret
  }
  eq(other: Text) { return other.text === this.text && other.className === this.className && other.title === this.title && other.caret === this.caret }
  toDOM(view: EditorView) {
    const dom = element('span', this.className, this.text)
    if (this.title) dom.title = this.title
    if (this.caret !== null) onPress(dom, () => putCursor(view, dom, this.caret!))
    return dom
  }
  ignoreEvent(e: Event) { return this.caret !== null && e.type === 'mousedown' }
}

/** A word that does something when pressed. */
export class Action extends WidgetType {
  text: string
  className: string
  title: string
  id: string
  run: (view: EditorView) => void
  /** `id` tells apart buttons that look the same but do something else. */
  constructor(text: string, className: string, title: string, id: string, run: (view: EditorView) => void) {
    super()
    this.text = text
    this.className = className
    this.title = title
    this.id = id
    this.run = run
  }
  eq(other: Action) { return other.text === this.text && other.className === this.className && other.id === this.id }
  toDOM(view: EditorView) {
    const dom = element('button', this.className, this.text)
    dom.type = 'button'
    dom.title = this.title
    onPress(dom, () => {})
    dom.addEventListener('click', () => this.run(view))
    return dom
  }
  ignoreEvent() { return true }
}

const wrap: Record<string, [string, string]> = {
  align: ['\\begin{aligned}', '\\end{aligned}'], flalign: ['\\begin{aligned}', '\\end{aligned}'], gather: ['\\begin{gathered}', '\\end{gathered}'],
  multline: ['\\begin{gathered}', '\\end{gathered}'], eqnarray: ['\\begin{array}{rcl}', '\\end{array}'],
}
/** The formula as KaTeX understands it. Equation numbers are left out, as headings have none either. */
export function formula(name: string, text: string): string {
  const inside = text.replace(/\\label\s*\{[^{}]*\}/g, '').replace(/\\(nonumber|notag)(?![a-zA-Z])/g, '')
  const base = name.replace(/\*$/, '')
  if (base === 'alignat') return `\\begin{alignedat}${inside}\\end{alignedat}`
  const [open, close] = Object.hasOwn(wrap, base) ? wrap[base] : ['', '']
  return `${open}${inside}\n${close}`
}
const extras = { '\\ensuremath': '#1', '\\num': '#1', '\\mathds': '\\mathbb{#1}', '\\mathbbm': '\\mathbb{#1}' }

/** Milliseconds spent on maths since the browser last got a turn. Past the limit formulas stay source, so no document can freeze the editor. */
let spent = 0
const mostSpent = 1500

/** Draws maths into `dom`, and returns what is wrong with it if it cannot. */
function draw(dom: HTMLElement, tex: string, display: boolean, macros: Record<string, string>): string {
  if (tex.length > 10_000) return 'This formula is too long to show here.'
  if (spent > mostSpent) return 'The formulas here take too long to show.'
  if (!spent) setTimeout(() => { spent = 0 })
  const start = performance.now()
  try {
    katex.render(tex, dom, { displayMode: display, throwOnError: true, trust: false, maxSize: 20, maxExpand: 300, strict: 'ignore', macros: { ...extras, ...macros } })
    return ''
  } catch (e) {
    dom.textContent = ''
    return (e as Error).message.replace(/^KaTeX parse error: /, '')
  } finally { spent += performance.now() - start }
}

export class Maths extends WidgetType {
  source: string
  /** Where the source begins, counted from where this stands. */
  offset: number
  tex: string
  display: boolean
  macros: Record<string, string>
  /** Shown under the source while it is being edited. */
  preview: boolean
  constructor(source: string, offset: number, tex: string, display: boolean, macros: Record<string, string>, preview = false) {
    super()
    this.source = source
    this.offset = offset
    this.tex = tex
    this.display = display
    this.macros = macros
    this.preview = preview
  }
  eq(other: Maths) { return other.source === this.source && other.offset === this.offset && other.display === this.display && other.macros === this.macros && other.preview === this.preview }
  get estimatedHeight() { return this.display ? 34 + 22 * this.source.split('\\\\').length : -1 }
  toDOM(view: EditorView) {
    const dom = element(this.display ? 'div' : 'span', this.display ? 'vis-display' : 'vis-inline')
    const inner = dom.appendChild(element('span', ''))
    const wrong = draw(inner, this.tex, this.display, this.macros)
    if (wrong) {
      inner.className = 'vis-source'
      inner.textContent = this.preview ? (this.tex.trim() ? `Cannot be shown yet: ${wrong}` : 'The formula appears here.') : this.source.trim()
      dom.title = wrong
    }
    if (this.preview) dom.classList.add('vis-preview')
    else {
      const labels = [...this.source.matchAll(/\\label\s*\{([^{}]*)\}/g)].map(m => m[1])
      if (labels.length) dom.append(element('span', 'vis-label', labels.join(', ')))
    }
    if (this.display) onPress(dom, () => putCursor(view, dom, this.offset + this.source.trimEnd().length))
    return dom
  }
  ignoreEvent(e: Event) { return this.display && e.type === 'mousedown' }
}

/** Follows a width such as `0.8\linewidth` or `6cm`, as part of the column. */
export function widthOf(options: string): string {
  const m = /(?:^|,)\s*width\s*=\s*(?:([\d.]+)\s*)?(\\(?:linewidth|textwidth|columnwidth)|cm|mm|in|pt|em)/.exec(options)
  if (!m) return ''
  const n = Number(m[1] || 1)
  if (!Number.isFinite(n) || n <= 0) return ''
  return m[2][0] === '\\' ? `${Math.min(100, Math.round(n * 100))}%` : `${Math.min(n, 2000)}${m[2]}`
}

export class Picture extends WidgetType {
  name: string
  width: string
  found: ReturnType<Context['image']>
  constructor(name: string, options: string, found: ReturnType<Context['image']>) {
    super()
    this.name = name
    this.width = widthOf(options)
    this.found = found
  }
  eq(other: Picture) { return other.name === this.name && other.width === this.width && other.found?.url === this.found?.url }
  get estimatedHeight() { return this.found ? 220 : -1 }
  toDOM(view: EditorView) {
    const dom = element('span', 'vis-picture')
    const { found } = this
    const say = (text: string) => { dom.replaceChildren(element('span', 'vis-placeholder', text)); view.requestMeasure() }
    if (!found) { say(this.name ? `${this.name} is not in the project` : 'No image chosen yet'); return dom }
    if (this.width) dom.style.width = this.width
    if (found.kind === 'other') { say(`Image: ${found.path}`); return dom }
    say(`Loading ${found.path}`)
    const show = async () => {
      if (found.kind === 'pdf') return void dom.replaceChildren(await firstPage(found.url))
      const url = await objectUrl(found.url)
      const img = element('img', '')
      img.alt = found.path
      img.draggable = false
      img.src = url
      // The picture stays on screen once decoded, so its address is not needed any longer.
      try { await img.decode() } finally { URL.revokeObjectURL(url) }
      dom.replaceChildren(img)
    }
    show().then(() => view.requestMeasure(), () => say(`${found.path} cannot be shown here`))
    return dom
  }
  ignoreEvent() { return false }
}

async function firstPage(url: string): Promise<HTMLCanvasElement> {
  // The library is loaded already, for the preview beside the editor.
  const pdfjs = await import('pdfjs-dist')
  const task = pdfjs.getDocument({ url, httpHeaders: keyHeader() })
  try {
    const page = await (await task.promise).getPage(1)
    const natural = page.getViewport({ scale: 1 })
    const viewport = page.getViewport({ scale: Math.min(4, 1400 / natural.width) })
    const canvas = element('canvas', '')
    canvas.width = viewport.width
    canvas.height = viewport.height
    await page.render({ canvas, viewport }).promise
    return canvas
  } finally { void task.destroy() }
}

/** Turns nodes into elements, for text that is shown but not edited in place. */
export function render(source: string, nodes: Node[], from: number, to: number, context: Context, into: HTMLElement) {
  let at = from
  const text = (end: number) => { if (end > at) into.append(source.slice(at, end).replace(/\s+/g, ' ')) }
  for (const node of nodes) {
    text(node.from)
    at = Math.max(at, node.to)
    if (node.kind === 'span') {
      const span = into.appendChild(element('span', `vis-${node.name}`))
      if (node.name === 'quote') span.append('“')
      render(source, node.children, node.start, node.end, context, span)
      if (node.name === 'quote') span.append('”')
    } else if (node.kind === 'char' || node.kind === 'link' || node.kind === 'code') into.append(element('span', `vis-${node.kind}`, node.text))
    else if (node.kind === 'join') into.append(' ')
    else if (node.kind === 'break') into.append(element('br', ''))
    else if (node.kind === 'cite' || node.kind === 'ref') {
      const { text, missing } = node.kind === 'cite' ? context.cite(node.name, node.text, node.options) : context.ref(node.name, node.text)
      into.append(element('span', `vis-token${missing ? ' vis-missing' : ''}`, text))
    } else if (node.kind === 'math') {
      const maths = into.appendChild(element('span', ''))
      if (draw(maths, formula(node.name, node.text), false, context.macros)) { maths.className = 'vis-source'; maths.textContent = source.slice(node.from, node.to) }
    } else if (node.kind !== 'comment' && node.kind !== 'indent') into.append(element('span', 'vis-source', source.slice(node.from, node.to)))
  }
  text(to)
}

const mostRows = 200
const mostCells = 50
const longestCell = 2000
export class Table extends WidgetType {
  source: string
  context: Context
  /** Where the source begins, counted from the start of the line. */
  offset: number
  constructor(source: string, offset: number, context: Context) {
    super()
    this.source = source
    this.offset = offset
    this.context = context
  }
  eq(other: Table) { return other.source === this.source && other.offset === this.offset && other.context === this.context }
  get estimatedHeight() { return 24 + 30 * Math.min(mostRows, this.source.split('\\\\').length) }
  toDOM(view: EditorView) {
    const dom = element('div', 'vis-table')
    const table = dom.appendChild(element('table', ''))
    const rows = readTable(this.source)
    // The first rule under a row makes everything above it the head of the table.
    const head = rows.findIndex((r, i) => i > 0 && r.ruled && r.cells.length > 0)
    for (const [i, row] of rows.slice(0, mostRows).entries()) {
      const tr = table.appendChild(element('tr', row.ruled ? 'ruled' : ''))
      for (const cell of row.cells.slice(0, mostCells)) {
        const td = tr.appendChild(element(i < head ? 'th' : 'td', ''))
        td.colSpan = cell.columns
        td.style.textAlign = cell.align === 'r' || cell.align === 'S' ? 'right' : cell.align === 'c' ? 'center' : 'left'
        td.dataset.at = String(cell.to)
        if (cell.text.length > longestCell) td.textContent = `${cell.text.slice(0, longestCell)}…`
        else render(cell.text, scanInline(cell.text), 0, cell.text.length, this.context, td)
      }
      if (row.cells.length > mostCells) tr.append(element('td', 'vis-placeholder', `${row.cells.length - mostCells} more`))
    }
    if (!rows.some(r => r.cells.length)) dom.replaceChildren(element('span', 'vis-placeholder', 'Empty table'))
    if (rows.length > mostRows) dom.append(element('p', 'vis-placeholder', `${rows.length - mostRows} more rows`))
    dom.title = 'Click a cell to edit it'
    onPress(dom, e => putCursor(view, dom, this.offset + Number((e.target as HTMLElement).closest<HTMLElement>('[data-at]')?.dataset.at ?? 0)))
    return dom
  }
  ignoreEvent(e: Event) { return e.type === 'mousedown' }
}
