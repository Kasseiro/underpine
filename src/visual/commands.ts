import { EditorSelection, type ChangeSpec, type EditorState, type TransactionSpec } from '@codemirror/state'
import { visualField } from './field.ts'
import { framesAt, headings, indexAt, lists, readTable, scanInline, type Node, type Scan } from './scan.ts'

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
    let base = s.starts[n]
    for (let nodes = s.chunks[n].nodes; ; ) {
      const node = nodes.find(x => x.kind !== 'join' && x.kind !== 'indent' && x.from + base <= from && x.to + base >= to)
      if (!node) break
      found.push(place(node, base))
      nodes = node.children
      if (node.kind !== 'table' && node.kind !== 'source') continue
      const cell = node.kind === 'table' ? cellAt(node, from - base, to - base) : argumentAt(state.sliceDoc(base + node.from, base + node.to), from - base - node.from, to - base - node.from)
      if (!cell) break
      nodes = scanInline(cell.text)
      base += node.from + cell.from
    }
  }
  return found
}
/** The argument of a command this editor does not know, which may well be text. */
function argumentAt(text: string, from: number, to: number) {
  if (!/^\\[a-zA-Z]+\*?[[{]/.test(text) || /^\\(begin|end)\b/.test(text)) return undefined
  let [depth, start] = [0, 0]
  for (const { 0: m, index } of text.matchAll(/\\[\s\S]|[{}]/g)) {
    if (m === '{' && depth++ === 0) start = index + 1
    else if (m === '}' && --depth === 0 && from >= start && to <= index) return { from: start, text: text.slice(start, index) }
  }
}
const cellAt = (table: Node, from: number, to: number) => readTable(table.text).flatMap(r => r.cells).find(c => from >= table.from + c.from && to <= table.from + c.to)
export function framesOf(state: EditorState, pos: number) {
  const s = scanOf(state)
  const i = indexAt(s, pos)
  return framesAt(s.chunks[i], pos - s.starts[i])
}

/** Styles that can end and start again on the other side of a paragraph break. */
const splittable = /^(bold|italic|mono|caps|underline|plain)$/
const ownMarkup = new RegExp(String.raw`%([^\n]*)|\\href\{https://\}|\\(?:begin|end)\s*\{(?:itemize|enumerate|description)\}(?:\[[^\]\n]{0,500}\])?|\\(?:item|textbf|textit|textsl|emph|texttt|textsc|underline|uline|textrm|textnormal|textup|mbox|text|${headings.join('|')})(?![a-zA-Z])\*?|\\([a-zA-Z]+|[\s\S])|[\s{}$[\]]`, 'g')
/** What the user wrote, without spaces and without the markup that the commands here add and take away. */
const essence = (text: string) => text.replace(ownMarkup, (_, comment?: string, command?: string) => (comment !== undefined ? `\u0001${comment.trim()}\u0002` : command && !/[()]/.test(command) ? `\\${command}\u0003` : ''))
/** How many paragraphs have braces or dollar signs without a partner, and how many lists are left open. */
function flaws(text: string): { paragraphs: number; lists: number } {
  let [paragraphs, open, depth, dollars, isBad] = [0, 0, 0, 0, false]
  for (const [m] of `${text}\n\n`.matchAll(/%[^\n]*|\\(?:begin|end)\s*\{(?:itemize|enumerate|description)\}|\\[\s\S]|[{}$]|\n(?=[ \t]*\n)/g)) {
    if (m.length > 2 && m[0] === '\\') open += m[1] === 'b' ? 1 : -1
    else if (m === '{') depth++
    else if (m === '}') isBad = --depth < 0 || isBad
    else if (m === '$') dollars++
    else if (m === '\n') { if (isBad || depth || dollars % 2) paragraphs++; [depth, dollars, isBad] = [0, 0, false] }
  }
  return { paragraphs, lists: open }
}

/**
 * The rule for every command: whatever the user wrote is still there afterwards, in the same order, and nothing is left
 * half open. A change that breaks it gives `refused` instead.
 */
const safely = (command: Command, refused: TransactionSpec | null = null): Command => state => {
  const spec = command(state)
  if (!spec?.changes) return spec
  const changes = state.changes(spec.changes)
  const s = scanOf(state)
  let [from, to] = [state.doc.length, 0]
  changes.iterChangedRanges((a, b) => { from = Math.min(from, a); to = Math.max(to, b) })
  from = s.starts[Math.max(0, indexAt(s, from) - 1)]
  const last = indexAt(s, to) + 1
  to = s.starts[last] ?? state.doc.length
  const before = state.sliceDoc(from, to)
  const after = changes.apply(state.doc).sliceString(from, changes.newLength - (state.doc.length - to))
  const [was, is] = [flaws(before), flaws(after)]
  if (essence(before) !== essence(after) || is.paragraphs > was.paragraphs || is.lists !== was.lists) return refused
  return { ...spec, changes, filter: false }
}

/** Whether a position is in a list that has no item yet, where LaTeX allows no text. */
export function beforeItems(state: EditorState, pos: number): boolean {
  // Right at an item it already counts.
  const frame = framesOf(state, state.sliceDoc(pos, pos + 5) === '\\item' ? Math.max(0, pos - 1) : pos).at(-1)
  return !!frame && lists.has(frame.name) && !frame.items
}
/** Whether commands may put something in at a position: not in the preamble, a comment, or anything shown as source. */
export const isText = (state: EditorState, pos = state.selection.main.head) => !beforeItems(state, pos) && pathAt(state, pos).every(({ node, from, to, start }) => {
  if (node.kind === 'setup' || node.kind === 'verbatim') return false
  if (node.kind === 'comment') return pos === from
  if (pos <= from || pos >= to) return true
  if (node.kind === 'span') return pos >= start
  if (node.kind === 'table') return !!cellAt(node, node.from + pos - from, node.from + pos - from)
  return node.kind === 'source' && !!argumentAt(state.sliceDoc(from, to), pos - from, pos - from)
})

const blocks = new Set(['item', 'begin', 'end', 'setup', 'table', 'image', 'comment', 'verbatim', 'code', 'input', 'note', 'label', 'break'])
const isBlock = (node: Node) => blocks.has(node.kind) || (node.kind === 'math' && node.display) || (node.kind === 'source' && !!node.lines)
const isHolder = (node: Node) => /^(heading|caption|title|subtitle|author|date|frame|term)$/.test(node.name) && node.kind === 'span'

/** The pieces of running text in a range. Styling never crosses paragraphs, items, headings, comments or the edge of other styling. */
function pieces(state: EditorState, from: number, to: number): { from: number; to: number }[] {
  const s = scanOf(state)
  const found: { from: number; to: number }[] = []
  const add = (a: number, b: number) => {
    const text = state.sliceDoc(a, b)
    const lead = /^\s*/.exec(text)![0].length
    if (lead < text.length) found.push({ from: a + lead, to: a + text.trimEnd().length })
  }
  const walk = (nodes: Node[], base: number, a: number, b: number) => {
    let at = a
    for (const node of nodes) {
      const n = place(node, base)
      if (n.to <= at || n.from >= b || node.kind === 'join' || node.kind === 'indent') continue
      const isCut = n.from < a || n.to > b
      if (isBlock(node)) { add(at, n.from); at = n.to }
      else if (node.kind === 'span' && (isCut || isHolder(node))) {
        add(at, n.from)
        if (Math.max(a, n.start) < Math.min(b, n.end)) walk(node.children, base, Math.max(a, n.start), Math.min(b, n.end))
        at = n.to
      } else if (isCut) {
        // Half a formula or half a command cannot be styled, so take all of it.
        at = Math.min(at, n.from)
        b = Math.max(b, n.to)
      }
    }
    if (at < b) add(at, b)
  }
  for (let i = indexAt(s, from); i < s.chunks.length && s.starts[i] < to; i++) walk(s.chunks[i].nodes, s.starts[i], Math.max(from, s.starts[i]), Math.min(to, s.starts[i] + s.chunks[i].length))
  return found
}
/** The selection, when it is one stretch of running text and nothing in it would be cut. */
export function onePiece(state: EditorState): { from: number; to: number } | null {
  const { from, to, empty } = state.selection.main
  if (empty) return isText(state) ? { from, to } : null
  const all = pieces(state, from, to)
  return all.length === 1 && all[0].from >= from && all[0].to <= to && !state.sliceDoc(from, all[0].from).trim() && !state.sliceDoc(all[0].to, to).trim() && isText(state, all[0].from) && isText(state, all[0].to) ? all[0] : null
}

function inside(state: EditorState, name: string, from: number, to: number): Placed | undefined {
  return pathAt(state, from, to).findLast(p => p.node.kind === 'span' && p.node.name === name)
}
/** The nodes that overlap a range, at any depth. */
export function within(state: EditorState, from: number, to: number): Placed[] {
  const s = scanOf(state)
  const found: Placed[] = []
  const look = (nodes: Node[], base: number) => {
    for (const node of nodes) {
      const n = place(node, base)
      if (n.to <= from || n.from >= to) continue
      found.push(n)
      look(node.children, base)
    }
  }
  for (let i = indexAt(s, from); i < s.chunks.length && s.starts[i] < to; i++) look(s.chunks[i].nodes, s.starts[i])
  return found
}

export interface Half { from: number; to: number; name: string; side: 'open' | 'close' | 'whole'; gap: string }
/** The markup in a range whose other half is outside it. `gap` is what separates it from text on the same line. */
export function halves(state: EditorState, from: number, to: number): Half[] {
  const found: Half[] = []
  const open: Half[] = []
  for (const { node, from: a, to: b, start, end } of within(state, from, to)) {
    const [hasStart, hasEnd] = [a >= from && start <= to, end >= from && b <= to]
    const isFrame = node.kind === 'span' && node.name === 'frame'
    if (node.kind === 'begin' || (isFrame && a >= from && b <= to)) {
      if (a >= from && b <= to) open.push({ from: a, to: b, name: node.kind === 'begin' ? node.name : node.options[0], side: 'whole', gap: '\n' })
    } else if (node.kind === 'end' || (node.kind === 'source' && /^\\end\s*\{document\}/.test(state.sliceDoc(a, Math.min(b, a + 100))))) {
      if (a < from || b > to) continue
      const name = node.kind === 'end' ? node.name : 'document'
      const partner = open.findLastIndex(h => h.name === name)
      if (partner >= 0) open.splice(partner, 1)
      else found.push({ from: a, to: b, name, side: 'whole', gap: '\n' })
    } else if ((node.kind === 'table' || node.kind === 'verbatim' || node.kind === 'source') && node.text && hasEnd !== a >= from) {
      const close = b - node.name.length - 6
      const body = node.kind === 'table' ? a + (readTable(node.text)[0]?.cells[0]?.from ?? start - a) : start
      if (a < from ? close >= from : body <= to) found.push({ from: a < from ? close : a, to: a < from ? b : body, name: node.name, side: 'whole', gap: '\n' })
    } else if ((node.kind === 'span' || node.kind === 'math') && hasStart !== hasEnd) {
      found.push({ from: hasStart ? a : end, to: hasStart ? start : b, name: node.name, side: hasStart ? 'open' : 'close', gap: !node.lines ? '' : node.kind === 'math' || isFrame ? '\n' : '\n\n' })
    }
  }
  return [...found, ...open].sort((x, y) => x.from - y.from)
}

export const isStyled = (state: EditorState, name: string) => {
  const { from, to } = state.selection.main
  if (inside(state, name, from, to)) return true
  if (from === to) return false
  const all = pieces(state, from, to)
  return all.length > 0 && all.every(p => inside(state, name, p.from, p.to))
}

/** Makes the selection bold and so on, or plain again when all of it already is. */
export const toggleStyle = (name: 'bold' | 'italic'): Command => safely(state => {
  const open = name === 'bold' ? '\\textbf{' : '\\emph{'
  const { main } = state.selection
  if (main.empty) {
    const { head } = main
    const found = inside(state, name, head, head)
    // At the end of bold text the command stops it; elsewhere it takes the styling away.
    if (found && found.start < found.end && head === found.end) return { selection: { anchor: found.to }, userEvent: 'select' }
    if (found && head !== found.to && head >= found.start) return unwrap(state, found)
    return isText(state) ? { changes: { from: head, insert: open + '}' }, selection: { anchor: head + open.length }, userEvent: 'input' } : null
  }
  const all = pieces(state, main.from, main.to)
  if (!all.length) return null
  const changes: ChangeSpec[] = []
  const styled = all.map(p => inside(state, name, p.from, p.to))
  if (styled.every(x => x !== undefined)) {
    for (const span of styled.filter((x, i) => i === 0 || x.from !== styled[i - 1]!.from)) {
      const own = all.filter((_, i) => styled[i]!.from === span.from)
      let [from, to] = [own[0].from, own.at(-1)!.to]
      // Other styling in between cannot be cut, so it goes along as a whole.
      const base = span.from - span.node.from
      for (const { kind, ...child } of span.node.children) {
        if (kind === 'join' || kind === 'indent') continue
        if (child.from + base < from && child.to + base > from) from = child.from + base
        if (child.from + base < to && child.to + base > to) to = child.to + base
      }
      changes.push(state.sliceDoc(span.start, from).trim() ? { from, insert: '}' } : { from: span.from, to: span.start })
      changes.push(state.sliceDoc(to, span.end).trim() ? { from: to, insert: state.sliceDoc(span.from, span.start) } : { from: span.end, to: span.to })
    }
  } else {
    all.forEach((p, i) => {
      if (styled[i]) return
      const inner = within(state, p.from, p.to).filter(n => n.node.kind === 'span' && n.node.name === name)
      changes.push({ from: p.from, insert: open }, ...inner.flatMap(n => [{ from: n.from, to: n.start }, { from: n.end, to: n.to }]), { from: p.to, insert: '}' })
    })
  }
  const set = state.changes(changes)
  // The selection keeps the same words, inside any new markup.
  const from = set.mapPos(all[0].from, 1)
  return { changes: set, selection: EditorSelection.single(from, Math.max(from, set.mapPos(all.at(-1)!.to, -1))), userEvent: 'input' }
})

function unwrap(state: EditorState, n: Placed): TransactionSpec {
  const changes = state.changes([{ from: n.from, to: n.start }, { from: n.end, to: n.to }])
  return { changes, selection: state.selection.map(changes), userEvent: 'input' }
}

const isBlankLine = (state: EditorState, number: number) => number < 1 || number > state.doc.lines || !state.doc.line(number).text.trim()
/** The line breaks it takes to begin a paragraph at a position, or to end one there. */
function gapBefore(state: EditorState, pos: number): string {
  const line = state.doc.lineAt(pos)
  return state.sliceDoc(line.from, pos).trim() ? '\n\n' : isBlankLine(state, line.number - 1) ? '' : '\n'
}
function gapAfter(state: EditorState, pos: number): string {
  const line = state.doc.lineAt(pos)
  return state.sliceDoc(pos, line.to).trim() ? '\n\n' : isBlankLine(state, line.number + 1) ? '' : '\n'
}

/** The paragraph a position is in, without the blank lines around it. */
function paragraph(state: EditorState, pos: number): { from: number; to: number } {
  let first = state.doc.lineAt(pos)
  let last = first
  if (!first.text.trim()) return { from: first.from, to: first.to }
  while (!isBlankLine(state, first.number - 1)) first = state.doc.line(first.number - 1)
  while (!isBlankLine(state, last.number + 1)) last = state.doc.line(last.number + 1)
  return { from: first.from, to: last.to }
}
/** Whether a heading or a list can stand at a position. */
const takesBlocks = (state: EditorState, pos: number) => isText(state, pos) && framesOf(state, pos).every(f => /^(multicols|landscape|spacing|titlepage|frame|block|column)$/.test(f.name))

export const headingAt = (state: EditorState): string => {
  const found = pathAt(state, state.selection.main.head).find(p => p.node.name === 'heading')
  return found && headings.includes(found.node.options[0]) ? found.node.options[0] : ''
}
/** The end of a label that follows directly, on the same line or the next. */
const afterLabel = (state: EditorState, pos: number) => pos + (/^[ \t]*\n?[ \t]*\\label\{[^{}\n]*\}/.exec(state.sliceDoc(pos, pos + 500))?.[0].length ?? 0)

/** Turns the paragraph into a heading, changes its level, or makes it plain text again when `name` is empty. */
export const setHeading = (name: string): Command => safely(state => {
  const { head } = state.selection.main
  const found = pathAt(state, head).find(p => p.node.name === 'heading')
  if (found) {
    if (name) return { changes: { from: found.from + 1, to: found.from + 1 + found.node.options[0].length, insert: name }, userEvent: 'input' }
    const end = afterLabel(state, found.to)
    const changes = state.changes([{ from: found.from, to: found.start, insert: gapBefore(state, found.from) }, { from: found.end, to: found.to }, { from: end, insert: gapAfter(state, end) }])
    return { changes, selection: { anchor: changes.mapPos(Math.max(head, found.start), 1) }, userEvent: 'input' }
  }
  if (!name || !takesBlocks(state, head)) return null
  const { from, to } = paragraph(state, head)
  const piece = from === to ? { from, to } : pieces(state, from, to).find(p => p.from <= head && p.to >= head)
  // Notes do not work inside headings, nor line breaks after them.
  if (!piece || /^\s*\\\\/.test(state.sliceDoc(piece.to, piece.to + 100)) || within(state, piece.from, piece.to).some(n => n.node.name === 'footnote') || pathAt(state, piece.from, piece.to).some(p => p.from < piece.from || p.to > piece.to)) return null
  const open = `${gapBefore(state, piece.from)}\\${name}{`
  return { changes: [{ from: piece.from, insert: open }, { from: piece.to, insert: '}' }], selection: { anchor: head + open.length }, userEvent: 'input' }
})

interface List { name: string; begin: Placed; end: Placed; items: Placed[] }
/** The innermost list around a position, with its own items only, or the one that `item` belongs to. */
export function listAt(state: EditorState, pos: number, item?: Placed | { to: number }): List | null {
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
        if (list && (item ? list.items.some(x => x.to === item.to) : list.begin.from < pos && n.to > pos)) return { ...list, end: n }
      } else if (node.kind === 'item' || node.name === 'term') open.at(-1)?.items.push(n)
    }
  }
  return null
}

/** Takes away a piece of markup, and its line when nothing else is on it. */
function without(state: EditorState, p: Placed, insert = ''): { from: number; to: number; insert: string } {
  const line = state.doc.lineAt(p.from)
  if (state.sliceDoc(line.from, p.from).trim() || state.sliceDoc(p.to, line.to).trim() || p.to > line.to) return { from: p.from, to: p.to, insert }
  return line.to < state.doc.length ? { from: line.from, to: line.to + 1, insert } : { from: Math.max(0, line.from - 1), to: line.to, insert }
}
/** Changes that turn items into paragraphs. A label stays, in bold. */
const plainItem = (n: Placed, gap: string): ChangeSpec[] => (n.node.name !== 'term' || n.start === n.end ? [{ from: n.from, to: n.to, insert: gap }]
  : [{ from: n.from, to: n.start, insert: `${gap}${n.node.children.some(c => c.name === 'bold') ? '{' : '\\textbf{'}` }, { from: n.end, to: n.end + 1, insert: '}' }])
const paragraphItems = (state: EditorState, items: Placed[]) => items.flatMap((n, i) => plainItem(n, i ? gapBefore(state, n.node.name === 'term' ? n.from : n.from + (n.node.start - n.node.from)) : ''))

/** Turns a whole list into paragraphs. `outer` is put in place of the first item instead of nothing. */
function unlist(state: EditorState, list: List, outer = ''): ChangeSpec[] {
  const before = outer ? '' : gapBefore(state, list.begin.from)
  const after = outer ? '' : gapAfter(state, list.end.to)
  return [without(state, list.begin, before), ...(outer ? [{ from: list.items[0].from, to: list.items[0].to, insert: outer }] : paragraphItems(state, list.items)), without(state, list.end, after)]
}

/** Spacing options suit any list; the rest say how one kind of item is labelled. */
const commonOptions = (options: string) => options.split(/,(?![^{]*\})/).filter(o => /^\s*(leftmargin|rightmargin|labelsep|itemindent|topsep|itemsep|parsep|partopsep|noitemsep|nosep|wide)\b/.test(o)).join(',')

export const toggleList = (name: 'itemize' | 'enumerate'): Command => safely(state => {
  const { main } = state.selection
  const list = listAt(state, main.head)
  if (list) {
    if (list.name === name) {
      const changes = state.changes(unlist(state, list))
      return { changes, selection: { anchor: changes.mapPos(main.head, 1) }, userEvent: 'input' }
    }
    const options = commonOptions(list.begin.node.options.join(','))
    return { changes: [{ from: list.begin.from, to: list.begin.to, insert: `\\begin{${name}}${options ? `[${options}]` : ''}` }, { from: list.end.from, to: list.end.to, insert: `\\end{${name}}` }], userEvent: 'input' }
  }
  const from = paragraph(state, main.from).from
  const { to } = paragraph(state, main.to)
  if (!takesBlocks(state, main.from) || !takesBlocks(state, main.to)) return null
  const across = within(state, from, to)
  if (across.some(n => n.from < from || n.to > to || isHolder(n.node) || ['begin', 'end', 'item', 'setup', 'note', 'input'].includes(n.node.kind) || (n.node.kind === 'source' && n.node.lines))) return null
  const text = state.sliceDoc(from, to)
  const indent = /^[ \t]*/.exec(text)![0]
  const breaks = [...text.matchAll(/\n(?:[ \t]*\n)+[ \t]*/g)].filter(m => !across.some(n => n.from < from + m.index && n.to > from + m.index + m[0].length))
  const changes = state.changes([
    { from, insert: `${indent}\\begin{${name}}\n` }, { from: from + indent.length, insert: '  \\item ' },
    ...breaks.map(m => ({ from: from + m.index, to: from + m.index + m[0].length, insert: `\n${indent}  \\item ` })), { from: to, insert: `\n${indent}\\end{${name}}` },
  ])
  return { changes, selection: { anchor: Math.min(changes.mapPos(main.head, 1), changes.newLength - (state.doc.length - to) - indent.length - name.length - 7) }, userEvent: 'input' }
})

/** Runs a command after taking away the selection, as one change. */
function instead(command: Command): Command {
  return state => {
    const { empty, from, to } = state.selection.main
    if (empty) return command(state)
    if (!isText(state, from) || !isText(state, to)) return null
    const first = state.update({ ...state.replaceSelection(''), userEvent: 'delete.selection' })
    const then = first.docChanged ? command(first.state) : null
    return then?.changes ? { ...then, changes: first.changes.compose(first.state.changes(then.changes)), filter: false } : null
  }
}

const indentAt = (state: EditorState, pos: number) => /^[ \t]*/.exec(state.doc.lineAt(pos).text)![0]

/** Enter, the way a word processor does it: a new paragraph, a new item, or out of a list or heading. */
export const enter: Command = instead(safely(state => {
  const { main } = state.selection
  if (state.selection.ranges.length > 1 || !isText(state, main.from)) return null
  let pos = main.from
  const path = pathAt(state, pos)
  // Between cells, or in a command that may not take paragraphs, a line break is just that.
  if (path.some(p => (p.node.kind === 'table' || p.node.kind === 'source') && p.from < pos && p.to > pos || p.node.name === 'term' && pos >= p.start && pos <= p.end)) return null
  const spaces = (at: number) => at + /^[ \t]*/.exec(state.sliceDoc(at, state.doc.lineAt(at).to))![0].length
  const insert = (text: string, at = pos, cursor = text.length): TransactionSpec =>
    ({ changes: { from: at, to: at === pos ? spaces(pos) : at, insert: text }, selection: { anchor: at + cursor }, scrollIntoView: true, userEvent: 'input' })

  const holder = path.find(p => isHolder(p.node) && pos >= p.start && pos <= p.to)
  if (holder) {
    if (/^(title|subtitle|author|date)$/.test(holder.node.name)) return {}
    // A label belongs to its heading, and a comment to its line, so go on after them.
    const label = afterLabel(state, holder.to)
    const end = label + /^[ \t]*(?:%[^\n]*)?/.exec(state.sliceDoc(label, state.doc.lineAt(label).to))![0].length
    return insert(holder.node.name === 'heading' ? '\n\n' : '\n' + indentAt(state, pos), end)
  }

  // Styling cannot go across a paragraph break: it ends before it and starts again after it.
  let [close, open] = ['', '']
  for (const p of path.filter(p => p.node.kind === 'span').reverse()) {
    if (pos <= p.from || pos >= p.to) continue
    if (pos === p.end) pos = p.to
    else if (pos === p.start) pos = p.from
    else if (!splittable.test(p.node.name)) return null
    else { close += '}'; open = state.sliceDoc(p.from, p.start) + open }
  }
  const frames = framesOf(state, pos)
  if (frames.length && lists.has(frames.at(-1)!.name)) {
    const list = listAt(state, pos)
    const item = list?.items.findLast(n => n.to <= pos)
    if (!list || !item) return null
    const until = Math.min(list.items.find(n => n.from >= pos)?.from ?? list.end.from, list.end.from)
    if (item.node.kind === 'item' && !state.sliceDoc(item.to, until).trim()) return leaveList(state, list, item)
    const isTerm = item.node.name === 'term'
    const text = `${close}\n${indentAt(state, item.from + (isTerm ? 0 : item.node.start - item.node.from))}\\item ${isTerm ? '[]' : ''}`
    return insert(text + open, pos, isTerm ? text.length - 1 : text.length + open.length)
  }
  if (frames.some(f => /^(sub|wrap)?(figure|table)/.test(f.name))) return null
  // One line break only separates words in LaTeX, so a new paragraph takes a blank line.
  return insert(`${close}${state.doc.lineAt(pos).text.trim() ? '\n\n' : '\n'}${indentAt(state, pos)}${open}`)
}))

function leaveList(state: EditorState, list: List, item: Placed): TransactionSpec {
  const outer = framesOf(state, list.begin.from).slice(0, -1).some(f => lists.has(f.name)) ? `${indentAt(state, list.begin.from)}\\item ` : ''
  const indent = indentAt(state, list.begin.from)
  const own = without(state, item)
  let changes
  let at = item.to
  if (list.items.length === 1) changes = unlist(state, list, outer)
  else if (item !== list.items.at(-1) && !outer) {
    // In the middle, the list is split in two around a new paragraph.
    const middle = `${own.from === item.from && state.doc.lineAt(own.from).from < own.from ? '\n' : ''}${indent}\\end{${list.name}}\n\n`
    changes = { from: own.from, to: own.to, insert: `${middle}\n\n${indent}${state.sliceDoc(list.begin.from, list.begin.to)}\n` }
    return { changes, selection: { anchor: own.from + middle.length }, scrollIntoView: true, userEvent: 'input' }
  } else {
    at = list.end.to
    changes = [own, { from: at, insert: outer ? `\n${outer}` : '\n\n' }]
  }
  const set = state.changes(changes)
  return { changes: set, selection: { anchor: set.mapPos(at, 1) }, scrollIntoView: true, userEvent: 'input' }
}

/** The bullet, indentation or joined line break that starts or ends at a position. */
function stepOver(state: EditorState, pos: number, side: 'from' | 'to'): Placed | undefined {
  const at = side === 'to' ? pos - 1 : pos
  return at < 0 ? undefined : within(state, at, at + 1).find(n => (n.node.kind === 'item' || n.node.kind === 'indent' || n.node.kind === 'join') && n[side] === pos)
}

/** Backspace right after something the cursor steps over: a bullet, or the line break inside a paragraph. */
export const backspace: Command = safely(state => {
  const { main } = state.selection
  if (!main.empty || state.selection.ranges.length > 1) return null
  const pos = main.head
  const node = stepOver(state, pos, 'to')
  if (!node) return null
  // The line break before indentation goes too, since the indentation is not to be seen.
  if (node.node.kind !== 'item') return node.from || node.node.kind === 'join' ? { changes: { from: node.node.kind === 'join' ? node.from : node.from - 1, to: pos }, userEvent: 'delete.backward' } : null
  const list = listAt(state, pos, node)
  if (!list) return {}
  const index = list.items.findIndex(n => n.to === pos)
  if (index > 0) {
    const from = state.doc.lineAt(node.from).from === node.from ? node.from - 1 : node.from
    return { changes: { from, to: pos }, selection: { anchor: from }, userEvent: 'delete.backward' }
  }
  let changes = unlist(state, list)
  if (list.items.length > 1) {
    // The list begins again before the second item, so the first one is left outside it.
    const next = list.items[1]
    const start = next.from + (next.node.kind === 'item' ? next.node.start - next.node.from : 0)
    const gap = gapBefore(state, start)
    const line = gap === '\n\n' ? next.from : state.doc.lineAt(next.from).from
    changes = [without(state, list.begin, gapBefore(state, list.begin.from)), ...plainItem(list.items[0], ''), { from: line, insert: `${gap}${indentAt(state, list.begin.from)}${state.sliceDoc(list.begin.from, list.begin.to)}\n` }]
  }
  const set = state.changes(changes)
  return { changes: set, selection: { anchor: set.mapPos(pos, -1) }, userEvent: 'input' }
}, {})

/** Delete at the end of a line, when the next one begins with a bullet or indentation. */
export const deleteForward: Command = safely(state => {
  const { main } = state.selection
  if (!main.empty || state.selection.ranges.length > 1) return null
  const line = state.doc.lineAt(main.head)
  if (main.head !== line.to || line.number === state.doc.lines) return null
  const node = stepOver(state, line.to, 'from') ?? stepOver(state, line.to + 1, 'from')
  if (!node) return null
  // Without its first item a list would begin with loose text.
  if (node.node.kind === 'item' && listAt(state, node.to, node)?.items[0].to === node.to) return {}
  return { changes: { from: main.head, to: node.to }, userEvent: 'delete.forward' }
}, {})

export const lineBreak: Command = instead(state => {
  const { main: { head } } = state.selection
  const line = state.doc.lineAt(head)
  const until = line.from + state.sliceDoc(line.from, head).trimEnd().length
  // It needs text before it: LaTeX has no line to end right after a bullet, a heading or a list.
  if (until === line.from || !isText(state) || within(state, line.from, head).some(({ node, to }) => to >= until && (isBlock(node) ? node.kind !== 'image' && node.kind !== 'code' : isHolder(node) && to <= head))) return null
  // At the end of a line that goes on in the next, a second line break would end the paragraph.
  const goesOn = head === line.to && !isBlankLine(state, line.number + 1)
  return { changes: { from: head, insert: goesOn ? '\\\\' : '\\\\\n' }, selection: { anchor: head + 3 + (goesOn ? indentAt(state, head + 1).length : 0) }, scrollIntoView: true, userEvent: 'input', filter: false }
})

export const inlineMath: Command = safely(state => {
  const { main } = state.selection
  const found = pathAt(state, main.from, main.to).find(p => p.node.kind === 'math')
  // Outside maths these characters mean something else, or nothing at all.
  if (found) return found.node.display || /[\\^_&{}]/.test(found.node.text) ? null : unwrap(state, found)
  const piece = onePiece(state)
  if (!piece || within(state, piece.from, piece.to).some(n => n.node.kind === 'math') || /(?<!\\)\$/.test(state.sliceDoc(piece.from, piece.to))) return null
  // Left empty, two dollar signs would begin a formula on a line of its own.
  const [open, close] = main.empty ? ['\\(', '\\)'] : ['$', '$']
  return { changes: [{ from: piece.from, insert: open }, { from: piece.to, insert: close }], selection: EditorSelection.range(piece.from + open.length, piece.to + open.length), userEvent: 'input' }
})

/** Puts a link around the selection, or an empty one at the cursor. */
export const addLink: Command = safely(state => {
  const piece = onePiece(state)
  const { from, to } = piece ?? { from: 0, to: 0 }
  if (!piece || [...pathAt(state, from, to), ...within(state, from, to)].some(n => n.node.kind === 'link' || n.node.name === 'link')) return null
  const open = '\\href{https://}{'
  return { changes: [{ from, insert: open }, { from: to, insert: '}' }], selection: { anchor: from + open.length - 2 }, userEvent: 'input' }
})

/** Where a block such as a figure goes: here on a blank line, and otherwise after the paragraph. Returns the text to put around it. */
export function blockPlace(state: EditorState): { from: number; before: string; after: string } | null {
  const { head } = state.selection.main
  if (!isText(state) && pathAt(state, head).some(p => ['setup', 'verbatim', 'comment'].includes(p.node.kind))) return null
  const line = state.doc.lineAt(head)
  if (!line.text.trim() && isText(state)) return { from: line.from, before: isBlankLine(state, line.number - 1) ? '' : '\n', after: isBlankLine(state, line.number + 1) ? '' : '\n' }
  const start = listAt(state, head)?.end.to ?? head
  let { to } = paragraph(state, start)
  // It stays inside what surrounds the text, such as a slide or the document, but not inside another figure.
  let depth = 0
  for (const n of within(state, start, to)) {
    if (n.node.kind === 'begin') depth++
    const isEnd = n.node.kind === 'end' && n.from >= start && --depth < 0
    if (isEnd && /^(sub|wrap)?(figure|table)/.test(n.node.name)) depth = 0
    else if (isEnd || (n.node.kind === 'source' && /^\\end\s*\{document\}/.test(state.sliceDoc(n.from, n.to)))) {
      const own = state.doc.lineAt(n.from)
      const from = state.sliceDoc(own.from, n.from).trim() ? n.from : own.from
      return { from, before: from > start ? gapBefore(state, from) : '\n\n', after: '\n\n' }
    }
  }
  return pathAt(state, to).some(p => p.from < to && p.to > to) || framesOf(state, to).some(f => /^(sub|wrap)?(figure|table)/.test(f.name)) ? null : { from: to, before: '\n\n', after: '' }
}

/** Where the cursor starts in a document that has not been edited yet: at its first running text, not in the preamble. */
export function startOf(state: EditorState): number {
  const s = scanOf(state)
  if (!s.chunks[0].nodes.some(n => n.kind === 'setup')) return 0
  for (let i = 1; i < s.chunks.length; i++) {
    for (const { at, blank } of s.chunks[i].lines) {
      const pos = s.starts[i] + at + (blank ? 0 : indentAt(state, s.starts[i] + at).length)
      if (!blank && pathAt(state, pos).length === 0) return pos
    }
  }
  return s.chunks[0].lines.find(l => l.blank && isText(state, l.at))?.at ?? s.starts[1] ?? state.doc.length
}
