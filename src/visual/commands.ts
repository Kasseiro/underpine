import { ChangeSet, EditorSelection, type ChangeSpec, type EditorState, type TransactionSpec } from '@codemirror/state'
import { visualField } from './field.ts'
import { framesAt, headings, indexAt, lists, type Node, type Scan } from './scan.ts'

/** What a command wants to change, or null when it does not apply. Kept apart from the editor so it can be tested. */
export type Command = (state: EditorState) => TransactionSpec | null

/** A node with positions counted from the start of the document. */
interface Placed { node: Node; from: number; to: number; start: number; end: number }
const place = (node: Node, base: number): Placed => ({ node, from: node.from + base, to: node.to + base, start: node.start + base, end: node.end + base })
const scanOf = (state: EditorState): Scan => state.field(visualField).scan

/** Everything around a position, outermost first. */
export function pathAt(state: EditorState, from: number, to = from): Placed[] {
  const s = scanOf(state)
  const found: Placed[] = []
  const i = indexAt(s, from)
  for (const n of s.starts[i] === from && i > 0 ? [i - 1, i] : [i]) {
    const base = s.starts[n]
    for (let nodes = s.chunks[n].nodes; ; ) {
      const node = nodes.find(x => x.kind !== 'join' && x.kind !== 'indent' && x.from + base <= from && x.to + base >= to)
      if (!node) break
      found.push(place(node, base))
      nodes = node.children
    }
  }
  return found
}
export function framesOf(state: EditorState, pos: number) {
  const s = scanOf(state)
  const i = indexAt(s, pos)
  return framesAt(s.chunks[i], pos - s.starts[i])
}

const blocks = new Set(['item', 'begin', 'end', 'setup', 'table', 'image', 'comment', 'verbatim', 'input', 'note', 'label', 'break'])
const isHolder = (node: Node) => node.name === 'heading' || /^(caption|title|subtitle|author|date|frame|term)$/.test(node.name)

/** The pieces of running text in a range. Styling never crosses paragraphs, items or headings. */
function pieces(state: EditorState, from: number, to: number): { from: number; to: number }[] {
  const s = scanOf(state)
  const found: { from: number; to: number }[] = []
  const add = (a: number, b: number) => {
    const text = state.sliceDoc(a, b)
    const lead = /^\s*/.exec(text)![0].length
    if (lead < text.length) found.push({ from: a + lead, to: a + text.trimEnd().length })
  }
  for (let i = indexAt(s, from); i < s.chunks.length && s.starts[i] < to; i++) {
    const base = s.starts[i]
    let at = Math.max(from, base)
    let stop = Math.min(to, base + s.chunks[i].length)
    for (const node of s.chunks[i].nodes) {
      const n = place(node, base)
      if (n.to <= at || n.from >= stop) continue
      if (node.kind === 'span' && isHolder(node)) {
        add(at, Math.min(stop, n.from))
        if (Math.max(at, n.start) < Math.min(stop, n.end)) add(Math.max(at, n.start), Math.min(stop, n.end))
        at = Math.max(at, n.to)
      } else if (blocks.has(node.kind) || (node.kind === 'math' && node.display) || (node.kind === 'source' && node.lines)) {
        add(at, Math.min(stop, n.from))
        at = Math.max(at, n.to)
      } else {
        // Half a formula or half a command cannot be styled, so take all of it.
        if (n.from < at && !(node.kind === 'span' && at >= n.start && stop <= n.end)) at = n.from
        if (n.to > stop && !(node.kind === 'span' && at >= n.start && stop <= n.end)) stop = n.to
      }
    }
    if (at < stop) add(at, stop)
  }
  return found
}

function inside(state: EditorState, name: string, from: number, to: number): Placed | undefined {
  return pathAt(state, from, to).findLast(p => p.node.kind === 'span' && p.node.name === name)
}
function within(state: EditorState, name: string, from: number, to: number): Placed[] {
  const s = scanOf(state)
  const found: Placed[] = []
  const look = (nodes: Node[], base: number) => {
    for (const node of nodes) {
      const n = place(node, base)
      if (n.to <= from || n.from >= to) continue
      if (node.kind === 'span' && node.name === name && n.from >= from && n.to <= to) found.push(n)
      look(node.children, base)
    }
  }
  for (let i = indexAt(s, from); i < s.chunks.length && s.starts[i] < to; i++) look(s.chunks[i].nodes, s.starts[i])
  return found
}

export const isStyled = (state: EditorState, name: string) => {
  const { from, to } = state.selection.main
  const found = inside(state, name, from, to)
  if (found) return true
  if (from === to) return false
  const all = pieces(state, from, to)
  return all.length > 0 && all.every(p => inside(state, name, p.from, p.to))
}

/** Makes the selection bold and so on, or plain again when all of it already is. */
export const toggleStyle = (name: 'bold' | 'italic'): Command => state => {
  const open = name === 'bold' ? '\\textbf{' : '\\emph{'
  const { main } = state.selection
  if (main.empty) {
    const found = inside(state, name, main.head, main.head)
    if (!found) return { changes: { from: main.head, insert: open + '}' }, selection: { anchor: main.head + open.length }, userEvent: 'input' }
    // At the end of bold text the command stops it; elsewhere it takes the styling away.
    if (found.start < found.end && main.head === found.end) return { selection: { anchor: found.to }, userEvent: 'select' }
    if (main.head === found.to || main.head < found.start) return { changes: { from: main.head, insert: open + '}' }, selection: { anchor: main.head + open.length }, userEvent: 'input' }
    return unwrap(state, [found])
  }
  const all = pieces(state, main.from, main.to)
  if (!all.length) return null
  const changes: ChangeSpec[] = []
  if (all.every(p => inside(state, name, p.from, p.to))) {
    for (const p of all) {
      const { from, to, start, end } = inside(state, name, p.from, p.to)!
      const first = p.from <= start || !state.sliceDoc(start, p.from).trim()
      const last = p.to >= end || !state.sliceDoc(p.to, end).trim()
      changes.push(first ? { from, to: start } : { from: p.from, insert: '}' }, last ? { from: end, to } : { from: p.to, insert: state.sliceDoc(from, start) })
    }
  } else {
    for (const p of all) {
      if (inside(state, name, p.from, p.to)) continue
      changes.push({ from: p.from, insert: open }, ...within(state, name, p.from, p.to).flatMap(n => [{ from: n.from, to: n.start }, { from: n.end, to: n.to }]), { from: p.to, insert: '}' })
    }
  }
  const set = state.changes(changes)
  // The selection keeps the same words, inside any new markup.
  const [first, last] = [all[0], all.at(-1)!]
  return { changes: set, selection: EditorSelection.single(set.mapPos(first.from, 1), Math.max(set.mapPos(first.from, 1), set.mapPos(last.to, -1))), userEvent: 'input' }
}

function unwrap(state: EditorState, found: Placed[]): TransactionSpec {
  const changes = state.changes(found.flatMap(n => [{ from: n.from, to: n.start }, { from: n.end, to: n.to }]))
  return { changes, selection: state.selection.map(changes), userEvent: 'input' }
}

/** The paragraph a position is in, without the blank lines around it. */
function paragraph(state: EditorState, pos: number): { from: number; to: number } {
  let first = state.doc.lineAt(pos)
  let last = first
  const isBlank = (n: number) => !state.doc.line(n).text.trim()
  if (!first.text.trim()) return { from: first.from, to: first.to }
  while (first.number > 1 && !isBlank(first.number - 1)) first = state.doc.line(first.number - 1)
  while (last.number < state.doc.lines && !isBlank(last.number + 1)) last = state.doc.line(last.number + 1)
  return { from: first.from, to: last.to }
}

export const headingAt = (state: EditorState): string => {
  const found = pathAt(state, state.selection.main.head).find(p => p.node.name === 'heading')
  return found && headings.includes(found.node.options[0]) ? found.node.options[0] : ''
}

/** Turns the paragraph into a heading, changes its level, or makes it plain text again when `name` is empty. */
export const setHeading = (name: string): Command => state => {
  const { head } = state.selection.main
  const found = pathAt(state, head).find(p => p.node.name === 'heading')
  if (found) {
    if (!name) return unwrap(state, [found])
    return { changes: { from: found.from + 1, to: found.from + 1 + found.node.options[0].length, insert: name }, userEvent: 'input' }
  }
  if (!name || framesOf(state, head).some(f => lists.has(f.name))) return null
  const { from, to } = paragraph(state, head)
  const all = from === to ? [{ from, to }] : pieces(state, from, to)
  const piece = all.find(p => p.from <= head && p.to >= head) ?? all[0]
  if (!piece || (from < to && pathAt(state, head).some(p => p.node.kind === 'setup' || p.node.kind === 'verbatim'))) return null
  const open = `\\${name}{`
  const changes = state.changes([{ from: piece.from, insert: open }, { from: piece.to, insert: '}' }])
  return { changes, selection: { anchor: Math.min(changes.mapPos(head, 1), piece.to + open.length) }, userEvent: 'input' }
}

interface List { name: string; begin: Placed; end: Placed; items: Placed[] }
/** The innermost list around a position, with its own items only. */
export function listAt(state: EditorState, pos: number): List | null {
  const s = scanOf(state)
  const open: { name: string; begin: Placed; items: Placed[] }[] = []
  for (let i = 0; i < s.chunks.length; i++) {
    for (const node of s.chunks[i].nodes) {
      const n = place(node, s.starts[i])
      if (node.kind === 'begin' && lists.has(node.name)) {
        if (n.from > pos && !open.length) return null
        open.push({ name: node.name, begin: n, items: [] })
      } else if (node.kind === 'end' && lists.has(node.name)) {
        const list = open.pop()
        if (list && list.begin.from <= pos && n.to >= pos) return { ...list, end: n }
      } else if (node.kind === 'item' || node.name === 'term') open.at(-1)?.items.push(n)
    }
  }
  return null
}

/** Whole lines of something, with the line break after it, or before it at the end of the document. */
function wholeLines(state: EditorState, p: Placed): { from: number; to: number } {
  const first = state.doc.lineAt(p.from)
  const last = state.doc.lineAt(p.to)
  if (state.sliceDoc(first.from, p.from).trim() || state.sliceDoc(p.to, last.to).trim()) return { from: p.from, to: p.to }
  return last.to < state.doc.length ? { from: first.from, to: last.to + 1 } : { from: Math.max(0, first.from - 1), to: last.to }
}

export const toggleList = (name: 'itemize' | 'enumerate'): Command => state => {
  const { main } = state.selection
  const list = listAt(state, main.head)
  if (list) {
    if (list.name !== name) {
      const swap = (p: Placed) => { const at = p.from + state.sliceDoc(p.from, p.to).indexOf('{') + 1; return { from: at, to: at + list.name.length, insert: name } }
      return { changes: [swap(list.begin), swap(list.end)], userEvent: 'input' }
    }
    // Every item becomes a paragraph.
    const changes = state.changes([wholeLines(state, list.begin), wholeLines(state, list.end), ...list.items.map((n, i) => ({ from: n.from, to: n.to, insert: i ? '\n' : '' }))])
    return { changes, selection: { anchor: changes.mapPos(main.head, 1) }, userEvent: 'input' }
  }
  const first = paragraph(state, main.from)
  const last = paragraph(state, main.to)
  if (pathAt(state, main.from).some(p => p.node.kind !== 'span' || isHolder(p.node))) return null
  const text = state.sliceDoc(first.from, last.to)
  if (/\\(begin|end|chapter|section|subsection|item)(?![a-zA-Z])/.test(text)) return null
  const indent = /^[ \t]*/.exec(text)![0]
  const items = text.split(/\n[ \t]*\n\s*/).map(t => `${indent}  \\item ${t.trim()}`)
  const open = `${indent}\\begin{${name}}\n`
  const insert = `${open}${items.join('\n')}\n${indent}\\end{${name}}`
  const lead = `${indent}  \\item `.length
  const inText = Math.max(0, Math.min(main.head - first.from - indent.length, items[0].length - lead))
  return { changes: { from: first.from, to: last.to, insert }, selection: { anchor: first.from + open.length + (first.from === last.from ? lead + inText : items.join('\n').length) }, userEvent: 'input' }
}

/** Enter, the way a word processor does it: a new paragraph, a new item, or out of a list or heading. */
export const enter: Command = state => {
  const { main } = state.selection
  if (state.selection.ranges.length > 1) return null
  const pos = main.from
  const path = pathAt(state, pos, main.to)
  // Source stays source: these take a plain line break.
  if (path.some(p => ['setup', 'verbatim', 'table', 'source', 'math', 'comment', 'code', 'image', 'cite', 'ref', 'link', 'label'].includes(p.node.kind) && p.from < pos && (p.to > pos || p.node.kind === 'comment'))) return null
  const line = state.doc.lineAt(pos)
  const indent = /^[ \t]*/.exec(line.text)![0]
  const holder = path.find(p => p.node.kind === 'span' && isHolder(p.node) && p.node.name !== 'term')
  if (holder && pos >= holder.start && pos <= holder.to) {
    // A label belongs to its heading, so go on after it.
    let end = state.doc.lineAt(holder.to)
    if (end.number < state.doc.lines && /^\s*\\label\{[^{}]*\}\s*$/.test(state.doc.line(end.number + 1).text)) end = state.doc.line(end.number + 1)
    const gap = holder.node.name === 'heading' ? '\n\n' : '\n' + indent
    return { changes: { from: end.to, insert: gap }, selection: { anchor: end.to + gap.length }, scrollIntoView: true, userEvent: 'input' }
  }
  const frames = framesOf(state, pos)
  const inList = frames.findLastIndex(f => lists.has(f.name))
  if (inList >= 0 && inList === frames.length - 1) {
    const list = listAt(state, pos)
    const item = list?.items.findLast(n => n.from <= pos)
    if (list && item && pos >= item.to) {
      const next = list.items.find(n => n.from >= pos)
      const until = Math.min(next?.from ?? list.end.from, list.end.from)
      if (item.node.kind === 'item' && main.empty && !state.sliceDoc(item.to, until).trim()) return leaveList(state, list, item)
      const text = `\n${/^[ \t]*/.exec(state.doc.lineAt(item.from).text)![0]}\\item ${item.node.name === 'term' ? '[]' : ''}`
      const at = pos + text.length - (item.node.name === 'term' ? 1 : 0)
      const rest = /^[ \t]*/.exec(state.sliceDoc(main.to, state.doc.lineAt(main.to).to))![0].length
      return { changes: { from: pos, to: main.to + rest, insert: text }, selection: { anchor: at }, scrollIntoView: true, userEvent: 'input' }
    }
  }
  if (frames.some(f => !/^(quote|quotation|abstract|center|document|minipage|column|multicols|frame|block|theorem|lemma|definition|proof|remark|example)$/.test(f.name) && !lists.has(f.name))) return null
  // One line break only separates words in LaTeX, so a new paragraph takes a blank line.
  const isOnBlank = !line.text.trim()
  const text = (isOnBlank ? '\n' : pos === line.from + indent.length ? '\n\n' : '\n\n') + indent
  return { changes: { from: pos, to: main.to, insert: text }, selection: { anchor: pos + text.length }, scrollIntoView: true, userEvent: 'input' }
}

function leaveList(state: EditorState, list: List, item: Placed): TransactionSpec {
  const outer = framesOf(state, list.begin.from - 1).some(f => lists.has(f.name)) ? listAt(state, list.begin.from) : null
  const own = wholeLines(state, item)
  const isOnly = list.items.length === 1
  const later = list.items.filter(n => n.from > item.from)
  const indent = /^[ \t]*/.exec(state.doc.lineAt(list.begin.from).text)![0]
  const text = outer ? `${indent}\\item ` : ''
  if (isOnly) {
    const from = state.doc.lineAt(list.begin.from).from
    return { changes: { from, to: state.doc.lineAt(list.end.to).to, insert: text }, selection: { anchor: from + text.length }, scrollIntoView: true, userEvent: 'delete' }
  }
  if (later.length && !outer) {
    // In the middle, the list is split in two around a new paragraph.
    const middle = `${indent}\\end{${list.name}}\n\n`
    const insert = `${middle}\n\n${indent}\\begin{${list.name}}\n`
    return { changes: { from: own.from, to: own.to, insert }, selection: { anchor: own.from + middle.length }, scrollIntoView: true, userEvent: 'input' }
  }
  const end = state.doc.lineAt(list.end.to).to
  // Outside a list the text goes on as a new paragraph.
  const after = outer ? `\n${text}` : '\n\n'
  const changes = ChangeSet.of([{ from: own.from, to: own.to }, { from: end, insert: after }], state.doc.length)
  return { changes, selection: { anchor: changes.mapPos(end, 1) }, scrollIntoView: true, userEvent: 'input' }
}

/** The bullet, indentation or joined line break that starts or ends at a position. */
function stepOver(state: EditorState, pos: number, side: 'from' | 'to') {
  const s = scanOf(state)
  const i = indexAt(s, pos)
  const at = pos - s.starts[i]
  const look = (nodes: Node[]): Node | undefined => {
    for (const n of nodes) {
      if (n.from > at) return
      if (n.to < at) continue
      if ((n.kind === 'item' || n.kind === 'indent' || n.kind === 'join') && n[side] === at) return n
      const inner = look(n.children)
      if (inner) return inner
    }
  }
  const node = look(s.chunks[i].nodes)
  return node && { kind: node.kind, from: node.from + s.starts[i], to: node.to + s.starts[i] }
}

/** Backspace right after something the cursor steps over: a bullet, or the line break inside a paragraph. */
export const backspace: Command = state => {
  const { main } = state.selection
  if (!main.empty || state.selection.ranges.length > 1) return null
  const pos = main.head
  const node = stepOver(state, pos, 'to')
  if (!node) return null
  const { from } = node
  if (node.kind === 'join') return { changes: { from, to: pos }, userEvent: 'delete.backward' }
  if (node.kind === 'indent') {
    if (!from) return null
    // The line break before it goes too, since the indentation is not to be seen. The guard has the last word.
    return { changes: { from: from - 1, to: pos }, userEvent: 'delete.backward' }
  }
  const list = listAt(state, pos)
  if (!list) return null
  const index = list.items.findIndex(n => n.to === pos)
  if (index > 0) {
    const previous = state.doc.lineAt(from)
    const joined = previous.from > 0 && previous.from === from ? from - 1 : from
    return { changes: { from: joined, to: pos }, selection: { anchor: joined }, userEvent: 'delete.backward' }
  }
  const item = list.items[0]
  if (list.items.length === 1) {
    if (!state.sliceDoc(item.to, list.end.from).trim()) {
      const begin = state.doc.lineAt(list.begin.from).from
      return { changes: { from: begin, to: state.doc.lineAt(list.end.to).to }, selection: { anchor: begin }, userEvent: 'input' }
    }
    const changes = state.changes([wholeLines(state, list.begin), { from: item.from, to: item.to }, wholeLines(state, list.end)])
    return { changes, selection: { anchor: changes.mapPos(pos, -1) }, userEvent: 'input' }
  }
  // The first item moves out, in front of the list.
  const end = list.items[1].from
  const begin = state.doc.lineAt(list.begin.from).from
  const body = state.sliceDoc(item.to, end).trimEnd()
  const changes = state.changes([{ from: begin, insert: `${body}\n\n` }, { from: item.from, to: end }])
  return { changes, selection: { anchor: begin }, userEvent: 'input' }
}

/** Delete at the end of a line, when the next one begins with a bullet or indentation. */
export const deleteForward: Command = state => {
  const { main } = state.selection
  if (!main.empty || state.selection.ranges.length > 1) return null
  const line = state.doc.lineAt(main.head)
  if (main.head !== line.to || line.number === state.doc.lines) return null
  const node = stepOver(state, line.to, 'from') ?? stepOver(state, line.to + 1, 'from')
  return node ? { changes: { from: main.head, to: node.to }, userEvent: 'delete.forward' } : null
}

export const lineBreak: Command = state => {
  const { from, to } = state.selection.main
  return { changes: { from, to, insert: '\\\\\n' }, selection: { anchor: from + 3 }, scrollIntoView: true, userEvent: 'input' }
}

export const inlineMath: Command = state => {
  const { main } = state.selection
  const found = pathAt(state, main.from, main.to).find(p => p.node.kind === 'math')
  if (found) return found.node.display ? null : unwrap(state, [found])
  const text = state.sliceDoc(main.from, main.to)
  if (/\n[ \t]*\n/.test(text)) return null
  return { changes: { from: main.from, to: main.to, insert: `$${text}$` }, selection: EditorSelection.range(main.from + 1, main.from + 1 + text.length), userEvent: 'input' }
}

/** Where a block such as a figure goes: here on a blank line, and otherwise after the paragraph. Returns the text to put around it. */
export function blockPlace(state: EditorState): { from: number; before: string; after: string } | null {
  const { head } = state.selection.main
  if (pathAt(state, head).some(p => p.node.kind === 'setup')) return null
  const line = state.doc.lineAt(head)
  const isBlankAfter = (at: number) => at >= state.doc.length || !state.doc.lineAt(at + 1).text.trim()
  if (!line.text.trim()) return { from: line.from, before: line.number > 1 && state.doc.line(line.number - 1).text.trim() ? '\n' : '', after: isBlankAfter(line.to) ? '' : '\n' }
  const list = listAt(state, head)
  const { to } = list ? { to: state.doc.lineAt(list.end.to).to } : paragraph(state, head)
  return { from: to, before: '\n\n', after: '' }
}
