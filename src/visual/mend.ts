import { Annotation, EditorSelection, EditorState, Prec, StateField, Transaction, type ChangeSpec, type TransactionSpec } from '@codemirror/state'
import { EditorView, ViewPlugin } from '@codemirror/view'
import { beforeItems, framesOf, halves, isText, pathAt, within, type Half } from './commands.ts'
import { onlyRemoves, visualField } from './field.ts'
import { indexAt, isCode, isKnown, lists, takesText } from './scan.ts'

/** Where the cursor belongs after a change that turned out differently: Vim puts it where it expected it itself, between `from` and `to`. */
interface Meant { from: number; to: number; at: number }
const meant = Annotation.define<Meant | null>()
/** Holds until the next key, as Vim sets the cursor more than once for a command. */
const expected = StateField.define<Meant | null>({
  create: () => null,
  update(old, tr) {
    const now = tr.annotation(meant)
    return now !== undefined ? now : tr.docChanged ? null : old
  },
})

/** The editor of these files, asked for the state of its Vim keys. */
interface WithVim { cm?: { state: { vim?: { insertMode: boolean; visualMode: boolean } } } }
let editor: EditorView & WithVim | null = null
const known = Prec.highest(ViewPlugin.define(view => { editor = view; return { destroy() { if (editor === view) editor = null } } }, {
  eventHandlers: { keydown(_, view) { if (view.state.field(expected)) view.dispatch({ annotations: meant.of(null) }) } },
}))
const isVimCommand = (state: EditorState) => {
  const vim = editor?.state === state ? editor.cm?.state.vim : undefined
  return !!vim && !vim.insertMode && !vim.visualMode
}

/** The braces in a piece of text that have no partner in it. */
function unpaired(text: string): string {
  let [close, open] = [0, 0]
  for (const [m] of text.matchAll(/%[^\n]*|\\[\s\S]|[{}]/g)) {
    if (m === '{') open++
    else if (m === '}' && --open < 0) { open = 0; close++ }
  }
  return '}'.repeat(close) + '{'.repeat(open)
}

/** What a deletion leaves out of sight has to stay whole. Puts back, around what comes in its place, the markup that text outside still needs. */
function missing(state: EditorState, from: number, to: number, inserted: string): { before: string; after: string; isRefused?: boolean } {
  const text = state.sliceDoc(from, to)
  const { setupOpen } = state.field(visualField)
  const nodes = within(state, from, to)
  const setup = setupOpen || /\\documentclass/.test(inserted) ? [] : nodes.filter(n => n.node.kind === 'setup' && n.from >= from && n.to <= to && n.to > n.from)
  const line = state.sliceDoc(state.doc.lineAt(from).from, from)
  let parts = halves(state, from, to)
  let rest = text
  // When the whole file goes, so does its last line.
  if (!setup.length && nodes.some(n => n.node.kind === 'setup' && n.to <= to)) parts = parts.filter(h => h.name !== 'document')
  const raw = nodes.filter(n => /^(code|verbatim)$/.test(n.node.kind) && n.from >= from && n.to <= to)
  for (const h of [...parts, ...raw].sort((a, b) => b.from - a.from)) rest = rest.slice(0, h.from - from) + rest.slice(h.to - from)
  // Somebody who selects just the markup wants it gone.
  const isMeant = (!state.selection.main.empty && !isVimCommand(state)) || parts.every(h => h.side === 'whole')
  if (isMeant && !setup.length && !raw.length && !/[^\s{}]/.test(rest) && !/^\s*\n/.test(text) && !(/^\s/.test(text) && line.trim())) return { before: '', after: '' }
  const left = line + inserted
  const right = state.sliceDoc(to, state.doc.lineAt(to).to)
  const ends = (pos: number, side: 'from' | 'to') => !setupOpen && pathAt(state, pos).some(p => p.node.kind === 'setup' && p[side] === pos)
  const isComment = !inserted.includes('\n') && pathAt(state, from).some(p => p.node.kind === 'comment' && !p.node.name && p.from < from && p.to < to)
  const beginsText = /\\begin\s*\{document\}[ \t]*(%.*)?$/.test(line)
  const endsText = /^\s*\\end\s*\{document\}/.test(right)
  // Some lines cannot be joined to their neighbour.
  if (!text.trim() && text.includes('\n') && !inserted.trim() && line.trim() && right.trim() && (isComment || beginsText || endsText || ends(from, 'to') || ends(to, 'from'))) return { before: '', after: '', isRefused: true }

  let after = ''
  let gap = isComment || (ends(from, 'to') && !inserted.trim()) ? '\n' : ''
  const put = (part: string) => {
    if (gap && `${left}${after}`.trim() && !after.endsWith(gap)) after += gap
    gap = ''
    after += part
  }
  if (nodes.some(n => n.node.kind === 'item' || n.node.name === 'term') && beforeItems(state, from) && !/^\s*\\item/.test(state.sliceDoc(to, to + 200)) && parts[0]?.name !== 'document') put('\\item ')
  for (const h of parts) {
    if (h.gap && h.side !== 'close') gap = h.gap
    if (h.name === 'document' && !left.trim() && !after) after = '\n'
    put(state.sliceDoc(h.from, h.to))
    if (h.gap && h.side !== 'open') gap = h.gap
    // A list has to begin with an item.
    if (h.side === 'whole' && lists.has(h.name) && nodes.some(n => n.from > h.from && (n.node.kind === 'item' || n.node.name === 'term'))) put('  \\item ')
  }
  const braces = unpaired(rest)
  if (braces) put(braces)
  if (ends(to, 'from') || (endsText && text.includes('\n'))) gap = '\n'
  if (right.trim()) {
    put('')
    // Without the space between them, a command and the word after it would become one.
    if (/\\[a-zA-Z]+$/.test(left + after) && /^[a-zA-Z]/.test(right) && !/^[a-zA-Z]/.test(text)) after += ' '
  }
  return { before: setup.length ? `${setup.map(n => state.sliceDoc(n.from, n.to)).join('\n')}\n\n` : '', after }
}

/**
 * Deleting into `\textbf{` or its closing brace from outside or inside would leave half a command, so the cursor goes
 * past it instead. With nothing in the braces all of it goes. A cursor inside the word `textbf` still edits it.
 */
function stepsOver(tr: Transaction): TransactionSpec | null {
  const state = tr.startState
  // The commands of Emacs select what they are about to delete.
  if (!onlyRemoves(tr) || tr.isUserEvent('move') || (tr.isUserEvent('delete') && !state.selection.main.empty) || state.selection.ranges.length > 1) return null
  const isVim = isVimCommand(state)
  let found: TransactionSpec | null = null
  tr.changes.iterChangedRanges((from, to) => {
    for (const { node, from: a, start, end, to: b } of within(state, from, to)) {
      // A character with its backslash is one character.
      if (node.kind === 'char' && b - a === 2 && state.sliceDoc(a, a + 1) === '\\' && from >= a && to <= b) found = { changes: { from: a, to: b }, userEvent: 'delete', scrollIntoView: true, filter: false }
      if ((node.kind !== 'span' && node.kind !== 'math') || (from <= a && to >= b)) continue
      for (const [first, last] of [[a, start], [end, b]]) {
        // Vim has moved its cursor by now, so taking the brace counts as coming from the text.
        const origin = isVim && last === start && to === last && from > first ? last : state.selection.main.anchor
        if (from >= last || to <= first || from < Math.min(origin, first) || to > Math.max(origin, last) || (origin > first && origin < last)) continue
        const spec = { scrollIntoView: true, userEvent: 'delete' }
        found = start === end ? { ...spec, changes: { from: a, to: b }, filter: false } : { ...spec, selection: { anchor: origin <= first ? last : first }, annotations: meant.of({ from: first, to: last, at: origin <= first ? last : first }) }
      }
    }
  })
  return found
}

/** Whether a change takes only part of `\end{document}`. */
function cutsEnd(tr: Transaction): boolean {
  let isCut = false
  tr.changes.iterChangedRanges((from, to) => {
    if (from < to) isCut ||= within(tr.startState, from, to).some(n => n.node.kind === 'source' && !(from <= n.from && to >= n.to) && /^\\end\s*\{document\}/.test(tr.startState.sliceDoc(n.from, n.to)))
  })
  return isCut
}

const keepWhole = EditorState.transactionFilter.of((tr: Transaction): TransactionSpec | readonly TransactionSpec[] => {
  if (!tr.docChanged || tr.isUserEvent('input.replace')) return tr
  const over = stepsOver(tr)
  if (over) return over
  if (cutsEnd(tr)) return []
  const changes: ChangeSpec[] = []
  let [ranges, anchor] = [0, 0]
  let isRefused = false
  let moved: Meant | undefined
  tr.changes.iterChanges((fromA, toA, fromB, toB, inserted) => {
    if (fromA === toA) return
    ranges++
    if (tr.isUserEvent('move.line')) { isRefused ||= halves(tr.startState, fromA, toA).length > 0; return }
    const { before, after, isRefused: isJoin } = missing(tr.startState, fromA, toA, inserted.toString())
    if (isJoin) isRefused = true
    if (before) changes.push({ from: fromB, insert: before })
    if (after) changes.push({ from: toB, insert: after })
    anchor = toB + before.length
    if (before) moved = { from: fromB, to: anchor, at: anchor }
  })
  if (isRefused) return []
  if (!changes.length) return tr
  return [tr, { changes, sequential: true, ...(ranges === 1 && !tr.isUserEvent('move') && tr.newSelection.main.empty ? { selection: { anchor } } : {}), ...(moved && { annotations: meant.of(moved) }) }]
})

/** A paragraph cannot end inside the braces of a command, so lines pasted there stay together. */
const pasted = EditorView.clipboardInputFilter.of((text, state) => {
  const { from, to } = state.selection.main
  return pathAt(state, from, to).some(p => p.node.kind === 'span' && p.node.name !== 'footnote' && p.node.name !== 'frame' && from >= p.start && to <= p.end) ? text.replace(/\s*\n\s*\n\s*/g, '\n') : text
})
/** Copies no markup without its other half. */
const copied = EditorView.clipboardOutputFilter.of((text, state) => {
  const all = state.selection.ranges.filter(r => !r.empty)
  if (all.map(r => state.sliceDoc(r.from, r.to)).join(state.lineBreak) !== text) return text
  return all.map(r => {
    const parts = halves(state, r.from, r.to)
    const whole = state.sliceDoc(r.from, r.to)
    const clean = parts.toReversed().reduce((s: string, h: Half) => s.slice(0, h.from - r.from) + s.slice(h.to - r.from), whole)
    return clean.trim() ? clean : whole
  }).join(state.lineBreak)
})

/** The commands of Vim act on the text under the cursor, so that has to be the text in the braces and not the markup before it. */
const aim = EditorState.transactionFilter.of(tr => {
  if (tr.docChanged || !tr.selection || tr.annotation(Transaction.userEvent) || tr.selection.ranges.length > 1 || !tr.selection.main.empty) return tr
  const state = tr.startState
  let { head } = tr.selection.main
  const expects = state.field(expected)
  if (expects && head >= expects.from && head <= expects.to) head = expects.at
  else if (isVimCommand(state) && head !== state.selection.main.head) {
    const old = state.selection.main.head
    for (const { node, from, start, end } of pathAt(state, head)) {
      if (from === head && start < end && (node.kind === 'span' || (node.kind === 'math' && !node.display)) && !(old > from && old < start)) head = start
    }
  }
  return head === tr.selection.main.head ? tr : [tr, { selection: EditorSelection.cursor(head), sequential: true }]
})

/** Whether a position is in ordinary text, where %, &, # and _ are meant as they look. */
function isProse(state: EditorState, pos: number, character: string): boolean {
  let isCell = false
  for (const { node, from, to, start, end } of pathAt(state, pos)) {
    if (node.kind === 'comment' ? pos > from : pos > from && pos < to) {
      if (node.kind === 'table') isCell = true
      else if (node.kind !== 'span' || pos < start || pos > end) return false
    } else if (node.kind === 'setup') return false
  }
  if (isCell && (character === '&' || !isText(state, pos))) return false
  const { scan, context } = state.field(visualField)
  // In an environment unknown here they may well mean something, but a comment would still take text away.
  if (character !== '%' && framesOf(state, pos).some(f => !isKnown(f.name) && !Object.hasOwn(context.theorems, f.name))) return false
  // What is still being written has no closing half yet.
  const environments = [...state.sliceDoc(Math.max(0, pos - 5000), pos).matchAll(/\\(begin|end)\s*\{([^{}\n]*)\}/g)]
  const last = environments.findLast(m => isCode(m[2]))
  if (!isCell && last?.[1] === 'begin') return false
  return isCell || !isOpen(state.sliceDoc(scan.starts[indexAt(scan, pos)], pos))
}
/** Whether a text ends inside maths, after a backslash, or in an argument that is not running text. */
function isOpen(text: string): boolean {
  const groups: string[] = []
  let [owner, at, isMaths] = ['', 0, false]
  for (const m of text.matchAll(/%[^\n]*|\\([a-zA-Z@]+)\*?|\\[\s\S]?|\$\$?|[{}[\]]/g)) {
    if (text.slice(at, m.index).trim()) owner = ''
    at = m.index + m[0].length
    if (m[0] === '\\') return true
    if (m[1]) owner = m[1]
    else if (m[0] === '{') { groups.push(owner); owner = '' }
    else if (m[0] === '}') {
      owner = groups.pop() ?? ''
      // After its address, or its name, comes text.
      if (owner === 'href' || /\\begin\s*\{(frame|\w*block)\}$/.test(text.slice(0, at))) owner = 'text'
    }
    else if (m[0] === '[' && owner) { groups.push(`[${owner}`); owner = '' }
    else if (m[0] === ']' && groups.at(-1)?.[0] === '[') owner = groups.pop()!.slice(1)
    else if (m[0][0] === '$') isMaths = !isMaths
    else if (/^\\[([]/.test(m[0])) isMaths = true
    else if (/^\\[)\]]/.test(m[0])) isMaths = false
  }
  return isMaths || groups.some(g => g && g !== '[item' && !takesText(g))
}

/** Typed in ordinary text, these are characters and not commands: a bare % would hide the rest of the line. */
const literal = EditorState.transactionFilter.of(tr => {
  if (!tr.docChanged || !tr.isUserEvent('input.type')) return tr
  const state = tr.startState
  const changes: ChangeSpec[] = []
  tr.changes.iterChanges((from, to, fromB, toB, inserted) => {
    const text = inserted.toString()
    // Vim pastes and repeats as if it were typing, but its r replaces one character by another.
    const isReplaced = isVimCommand(state) && to - from === 1 && text.length === 1
    if (/[\\{}$\n]/.test(text) || (text.length > 1 && tr.isUserEvent('input.type.compose')) || (isVimCommand(state) && !isReplaced)) return
    // A character with its backslash is replaced as a whole.
    const pair = isReplaced && within(state, from, to).find(n => n.node.kind === 'char' && n.to - n.from === 2 && state.sliceDoc(n.from, n.from + 1) === '\\')
    if (pair && from === pair.from) changes.push({ from: toB, to: toB + 1 })
    else if (pair && !/[%&#_]/.test(text)) changes.push({ from: fromB - 1, to: fromB })
    for (const m of text.matchAll(/[%&#_]/g)) if (isProse(state, from, m[0])) changes.push({ from: fromB + m.index, insert: '\\' })
  })
  return changes.length ? [tr, { changes, sequential: true }] : tr
})

export const mend = [expected, known, keepWhole, pasted, copied, aim, literal]
