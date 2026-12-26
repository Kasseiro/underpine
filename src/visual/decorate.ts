import type { Range as Selected } from '@codemirror/state'
import { Decoration, type EditorView } from '@codemirror/view'
import type { Context } from './context.ts'
import { framesAt, isKnown, lastUpTo, lists, type Chunk, type Frame, type Node } from './scan.ts'
import { Action, formula, Maths, Picture, Table, Text } from './widgets.ts'

export interface Selection { from: number; to: number }
/** Kept with every decoration that hides source, so that a deletion can be checked against what it stands for. */
export interface Hidden { before: number; after: number; setup?: boolean }
export interface Drawing {
  /** Hides whole lines or line breaks, so the editor has to know it for the whole document. */
  blocks: Selected<Decoration>[]
  /** Everything else, needed only for the part on screen. */
  inline: Selected<Decoration>[]
  atoms: Selected<Decoration>[]
}

const cached = (make: (className: string) => Decoration) => {
  const made = new Map<string, Decoration>()
  return (className: string) => made.get(className) ?? (made.set(className, make(className)), made.get(className)!)
}
const styled = cached(className => Decoration.mark({ class: className }))
const row = cached(className => Decoration.line({ class: className }))
const link = (url: string) => Decoration.mark({ class: 'vis-link', attributes: { 'data-url': url, title: `${url}\nCtrl+click to open` } })
const space = new Text(' ')

const placeholders: Record<string, string> = { heading: 'Heading', caption: 'Caption', title: 'Title', subtitle: 'Subtitle', author: 'Author', date: 'Date', frame: 'Slide title' }
const notes: Record<string, string> = {
  maketitle: 'Title is printed here', titlepage: 'Title is printed here', tableofcontents: 'Table of contents', listoffigures: 'List of figures', listoftables: 'List of tables',
  printbibliography: 'List of references', bibliography: 'List of references', newpage: 'Page break', clearpage: 'Page break', cleardoublepage: 'Page break', pagebreak: 'Page break', appendix: 'Appendix starts here',
}
const isFigure = (name: string) => /^(sub|wrap)?figure/.test(name)
const isTable = (name: string) => /^(sub|wrap)?table/.test(name)
const today = () => new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })

/** Styles that follow from the environments around a line. */
function surroundings(frames: Frame[], context: Context): string {
  const depth = Math.min(6, frames.filter(f => lists.has(f.name)).length)
  const classes = depth ? [`vis-depth${depth}`] : []
  for (const { name } of frames) {
    if (name === 'abstract') classes.push('vis-abstract')
    else if (/^quot|^verse/.test(name)) classes.push('vis-quotation')
    else if (name === 'center' || isFigure(name) || isTable(name)) classes.push('vis-centre')
    else if (Object.hasOwn(context.theorems, name)) classes.push('vis-statement')
    else if (!isKnown(name)) classes.push('vis-foreign')
  }
  return [...new Set(classes)].join(' ')
}

/**
 * Works out how one chunk looks. Whatever the cursor touches is shown as source, and so is anything
 * a selection covers only in part, so nothing can be deleted without being seen.
 */
export function decorate(text: string, chunk: Chunk, base: number, selection: readonly Selection[], context: Context, setupOpen: boolean, toggleSetup: (view: EditorView) => void): Drawing {
  const blocks: Drawing['blocks'] = []
  const inline: Drawing['inline'] = []
  const atoms: Drawing['atoms'] = []
  const near = selection.filter(r => r.to >= base && r.from <= base + chunk.length).map(r => ({ from: r.from - base, to: r.to - base }))
  const touched = (from: number, to: number) => near.some(r => (r.from === r.to ? r.from >= from && r.from <= to : r.from < to && r.to > from && !(r.from <= from && r.to >= to)))
  const style = (from: number, to: number, className: string) => { if (from < to) inline.push(styled(className).range(base + from, base + to)) }
  const replace = (deco: Decoration, from: number, to: number, block = false) => {
    const isBlock = block || text.slice(from, to).includes('\n')
    ;(isBlock ? blocks : inline).push(deco.range(base + from, base + to))
  }
  /** Hides `from` to `to`, which belong to the node between `first` and `last`. */
  const hide = (from: number, to: number, first: number, last: number, widget?: Text | Maths | Picture | Table | Action, block = false) => {
    if (from >= to) return
    const hidden: Hidden = { before: from - first, after: last - to }
    replace(Decoration.replace({ widget, block, hidden }), from, to, block)
  }
  const atom = (from: number, to: number, widget?: Text) => {
    if (from >= to) return
    const deco = Decoration.replace({ widget })
    replace(deco, from, to)
    atoms.push(deco.range(base + from, base + to))
  }
  const line = (at: number, className: string) => inline.push(row(className).range(base + at))
  const lineIndex = (at: number) => lastUpTo(chunk.lines, l => l.at, at)
  const lineOf = (at: number) => chunk.lines[lineIndex(at)]?.at ?? 0
  const sourceLines = (from: number, to: number, className = 'vis-code') => { for (let i = lineIndex(from); i < chunk.lines.length && chunk.lines[i].at <= to; i++) if (chunk.lines[i].at >= from) line(chunk.lines[i].at, className) }
  const source = (node: Node) => {
    style(node.from, node.to, 'vis-source')
    if (text.slice(node.from, node.to).includes('\n')) sourceLines(node.from, node.to)
  }
  /** Hides lines that only say how things are arranged, or puts a title in their place. */
  const hideLines = (node: Node, widget?: Text) => {
    if (!node.lines) return hide(node.from, node.to, node.from, node.to, widget)
    const [from, to] = node.lines
    if (widget) hide(from, to, from, to, widget)
    else hide(from, to, from, to, undefined, true)
  }

  const span = (node: Node) => {
    const { from, to, start, end, name } = node
    const inContent = near.some(r => r.from < r.to && r.from >= start && r.to <= end)
    const open = !inContent && touched(from, to)
    const isEmpty = start === end
    if (node.lines) atom(node.lines[0], from)
    if (name === 'heading') line(lineOf(from), `vis-heading vis-h${node.n}`)
    else if (name === 'frame') line(lineOf(from), node.options[0] === 'frame' ? 'vis-heading vis-frame' : 'vis-heading vis-h5')
    else if (/^(title|subtitle|author|date)$/.test(name)) line(lineOf(from), `vis-front vis-${name}`)
    if (isEmpty && !open) {
      if (Object.hasOwn(placeholders, name)) hide(from, to, from, to, new Text(placeholders[name], `vis-placeholder vis-${name}`, '', start - from))
      else style(from, to, 'vis-source')
      return
    }
    const figure = name === 'caption' ? framesAt(chunk, from).findLast(f => isFigure(f.name) || isTable(f.name)) : undefined
    const lead = name === 'quote' ? new Text('“') : figure ? new Text(isFigure(figure.name) ? 'Figure: ' : 'Table: ', 'vis-lead') : name === 'footnote' ? new Text('†', 'vis-dagger', 'Footnote') : undefined
    if (open) { style(from, start, 'vis-syntax'); style(end, to, 'vis-syntax') }
    else {
      hide(from, start, from, to, lead)
      hide(end, to, from, to, name === 'quote' ? new Text('”') : name === 'term' ? new Text(' ') : undefined)
    }
    if (!isEmpty) {
      if (name === 'link') inline.push(link(node.text).range(base + start, base + end))
      else style(start, end, `vis-${name}`)
    }
    each(node.children)
  }

  const hasLook = (name: string) => isKnown(name) || Object.hasOwn(context.theorems, name)
  const each = (nodes: Node[]) => { for (const node of nodes) one(node) }
  const one = (node: Node) => {
    const { kind, from, to, name } = node
    const open = touched(...(node.lines ?? [from, to]))
    switch (kind) {
      case 'span': return span(node)
      case 'join': return atom(from, to, space)
      case 'indent': return atom(from, to)
      case 'item': {
        const depth = Number(node.options[0])
        const bullet = name === 'enumerate' ? (depth === 2 ? `(${String.fromCharCode(97 + ((node.n - 1) % 26))})` : `${node.n}.`) : depth % 2 ? '•' : '–'
        return atom(from, to, new Text(bullet, 'vis-bullet'))
      }
      case 'char': return open ? style(from, to, 'vis-syntax') : hide(from, to, from, to, new Text(name === 'today' ? today() : node.text))
      case 'break': return open ? style(from, to, 'vis-syntax') : hide(from, to, from, to, new Text('↵', 'vis-faint', 'Line break'))
      case 'math': {
        const lines = node.lines
        const [first, last] = lines ?? [from, to]
        const drawn = (preview: boolean) => new Maths(node.text, node.start - (preview ? last : first), formula(name, node.text), node.display, context.macros, preview)
        if (!open) return hide(first, last, first, last, drawn(false), !!lines)
        source(node)
        if (lines) {
          sourceLines(first, last)
          blocks.push(Decoration.widget({ widget: drawn(true), block: true, side: 1 }).range(base + last))
        }
        return
      }
      case 'cite': case 'ref': {
        if (open) return source(node)
        const { text, title, missing } = kind === 'cite' ? context.cite(name, node.text, node.options) : context.ref(name, node.text)
        return hide(from, to, from, to, new Text(text || '?', `vis-token${missing ? ' vis-missing' : ''}`, title))
      }
      case 'label': return open ? source(node) : hide(from, to, from, to, new Text(node.text, 'vis-label', 'Label'))
      case 'link':
        if (open) return source(node)
        hide(from, node.start, from, to)
        if (node.start < node.end) inline.push(link(node.text).range(base + node.start, base + node.end))
        return hide(node.end, to, from, to)
      case 'code': return open ? source(node) : hide(from, to, from, to, new Text(node.text, 'vis-mono'))
      case 'image': return open ? source(node) : hide(from, to, from, to, new Picture(node.text, node.options.join(','), context.image(node.text)))
      case 'input': {
        const path = context.file(node.text)
        if (open || !path) return source(node)
        return hide(node.lines?.[0] ?? from, to, from, to, new Action(path, 'vis-file', `Open ${path}`, path, () => context.open(path)))
      }
      case 'note':
        if (open) return source(node)
        return name === 'centering' ? hideLines(node) : hide(node.lines?.[0] ?? from, to, from, to, new Text(notes[name] ?? name, 'vis-note', text.slice(from, to)))
      case 'begin': {
        if (open || !hasLook(name)) return source(node)
        if (name === 'abstract') line(lineOf(from), 'vis-centre')
        const title = Object.hasOwn(context.theorems, name) ? context.theorems[name] : name === 'proof' ? 'Proof' : name === 'abstract' ? 'Abstract' : name === 'frame' ? 'Slide' : ''
        return hideLines(node, title ? new Text(title + (node.options[0] ? ` (${node.options[0]})` : ''), name === 'frame' ? 'vis-note' : 'vis-named', '', to - (node.lines?.[0] ?? from) - (node.options.length ? 1 : 0)) : undefined)
      }
      case 'end': return open || !hasLook(name) ? source(node) : hideLines(node)
      case 'table': {
        const [first, last] = node.lines ?? [from, to]
        return open ? source(node) : hide(first, last, first, last, new Table(text.slice(from, to), from - first, context), !!node.lines)
      }
      case 'verbatim': {
        const body = text.indexOf('\n', from)
        const tail = text.lastIndexOf('\n', to - 1)
        style(from, to, 'vis-mono')
        if (!node.lines || body < 0 || body >= tail) return sourceLines(from, to)
        sourceLines(body + 1, tail, 'vis-verbatim')
        const [first, last] = node.lines
        for (const [a, b] of [[first, body], [tail + 1, last]]) {
          if (a < b && touched(a, b)) style(a, b, 'vis-source')
          else hide(a, b, a, b, undefined, true)
        }
        return
      }
      case 'comment':
        style(from, to, 'vis-comment')
        if (name) sourceLines(from + 1, to)
        return
      case 'setup': {
        const first = node.n === 0
        const inside = near.some(r => r.from > from && r.from < to || r.to > from && r.to < to)
        const isOpen = setupOpen || inside
        if (first) {
          const count = text.slice(0, chunk.length).trimEnd().split('\n').length
          const button = new Action(isOpen ? 'Hide document setup' : `Document setup, ${count} ${count === 1 ? 'line' : 'lines'}`, 'vis-setup', isOpen ? 'Fold the preamble away' : 'Show the preamble', String(isOpen), toggleSetup)
          if (isOpen) blocks.push(Decoration.widget({ widget: button, block: true, side: -1 }).range(base + from))
          else replace(Decoration.replace({ widget: button, block: true, hidden: { before: 0, after: 0, setup: true } satisfies Hidden }), from, to, true)
        } else if (!isOpen && from < to) replace(Decoration.replace({ block: true, hidden: { before: 0, after: 0, setup: true } satisfies Hidden }), from, to, true)
        if (isOpen) sourceLines(from, to)
        return
      }
      case 'source': return /^\\end\{document\}/.test(text.slice(from, to)) && !open ? hide(from, to, from, to, new Text('End of document', 'vis-note', text.slice(from, to))) : source(node)
    }
  }
  each(chunk.nodes)

  let frame = 0
  let around = ''
  let known: Frame[] | null = null
  for (const { at, blank } of chunk.lines) {
    // Indentation comes before the environment that opens or closes on the line.
    const content = blank ? at : at + /^[ \t]*/.exec(text.slice(at, at + 200))![0].length
    while (frame + 1 < chunk.frames.length && chunk.frames[frame + 1][0] <= content) frame++
    const frames = chunk.frames[frame]?.[1] ?? chunk.before
    if (frames !== known) { known = frames; around = surroundings(frames, context) }
    const isEmptyLine = blank && !near.some(r => r.from === r.to && r.from >= at && lineOf(r.from) === at)
    if (around) line(at, around)
    if (isEmptyLine && chunk.length > 0) line(at, 'vis-blank')
  }
  return { blocks, inline, atoms }
}
