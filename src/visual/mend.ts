import { EditorState, type ChangeSpec, type Transaction, type TransactionSpec } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { beforeItems, halves, pathAt, within, type Half } from './commands.ts'
import { onlyRemoves, visualField } from './field.ts'
import { lists } from './scan.ts'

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
function missing(state: EditorState, from: number, to: number, inserted: string): { before: string; after: string } {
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
  if (!setup.length && !raw.length && !/[^\s{}]/.test(rest) && !/^\s*\n/.test(text) && !(/^\s/.test(text) && line.trim())) return { before: '', after: '' }
  const left = line + inserted
  const right = state.sliceDoc(to, state.doc.lineAt(to).to)
  const ends = (pos: number, side: 'from' | 'to') => !setupOpen && pathAt(state, pos).some(p => p.node.kind === 'setup' && p[side] === pos)
  const isComment = !inserted.includes('\n') && pathAt(state, from).some(p => p.node.kind === 'comment' && !p.node.name && p.from < from && p.to < to)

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
    put(state.sliceDoc(h.from, h.to))
    if (h.gap && h.side !== 'open') gap = h.gap
    // A list has to begin with an item.
    if (h.side === 'whole' && lists.has(h.name) && nodes.some(n => n.from > h.from && (n.node.kind === 'item' || n.node.name === 'term'))) put('  \\item ')
  }
  const braces = unpaired(rest)
  if (braces) put(braces)
  if (ends(to, 'from')) gap = '\n'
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
  const origin = state.selection.main.anchor
  let found: TransactionSpec | null = null
  tr.changes.iterChangedRanges((from, to) => {
    for (const { node, from: a, start, end, to: b } of within(state, from, to)) {
      if ((node.kind !== 'span' && node.kind !== 'math') || (from <= a && to >= b)) continue
      for (const [first, last] of [[a, start], [end, b]]) {
        if (from >= last || to <= first || from < Math.min(origin, first) || to > Math.max(origin, last) || (origin > first && origin < last)) continue
        const spec = { scrollIntoView: true, userEvent: 'delete' }
        found = start === end ? { ...spec, changes: { from: a, to: b }, filter: false } : { ...spec, selection: { anchor: origin <= first ? last : first } }
      }
    }
  })
  return found
}

const keepWhole = EditorState.transactionFilter.of((tr: Transaction): TransactionSpec | readonly TransactionSpec[] => {
  if (!tr.docChanged || tr.isUserEvent('input.replace')) return tr
  const over = stepsOver(tr)
  if (over) return over
  const changes: ChangeSpec[] = []
  let [ranges, anchor] = [0, 0]
  let isRefused = false
  tr.changes.iterChanges((fromA, toA, fromB, toB, inserted) => {
    if (fromA === toA) return
    ranges++
    if (tr.isUserEvent('move.line')) { isRefused ||= halves(tr.startState, fromA, toA).length > 0; return }
    const { before, after } = missing(tr.startState, fromA, toA, inserted.toString())
    if (before) changes.push({ from: fromB, insert: before })
    if (after) changes.push({ from: toB, insert: after })
    anchor = toB + before.length
  })
  if (isRefused) return []
  if (!changes.length) return tr
  return [tr, { changes, sequential: true, ...(ranges === 1 && !tr.isUserEvent('move') && tr.newSelection.main.empty ? { selection: { anchor } } : {}) }]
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

export const mend = [keepWhole, pasted, copied]
