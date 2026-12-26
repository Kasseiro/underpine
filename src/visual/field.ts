import { EditorSelection, EditorState, Facet, RangeSet, StateEffect, StateField, type Range as Placed, type Text as Doc, type Transaction, type TransactionSpec } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin, type DecorationSet, type ViewUpdate } from '@codemirror/view'
import { emptyContext, type Context } from './context.ts'
import { decorate, type Hidden, type Selection } from './decorate.ts'
import { indexAt, rescan, scan, type Scan } from './scan.ts'

export const setContext = StateEffect.define<Context>()
export const openSetup = StateEffect.define<boolean>()
/** While the mouse is down nothing changes shape, or the text would slip away under the pointer. */
export const hold = StateEffect.define<boolean>()
const startContext = Facet.define<Context, Context>({ combine: values => values[0] ?? emptyContext })

export interface Visual {
  scan: Scan
  /** Hidden lines and line breaks. The rest is drawn only where it is on screen. */
  blocks: DecorationSet
  /** Ranges the cursor steps over as if they were one character. */
  atoms: DecorationSet
  context: Context
  setupOpen: boolean
  held: boolean
  /** The selection the drawing was made for. It lags behind while held. */
  selection: readonly Selection[]
}

const selectionOf = (state: EditorState): Selection[] => state.selection.ranges.map(({ from, to }) => ({ from, to }))
const toggleSetup = (view: EditorView) => {
  const open = !view.state.field(visualField).setupOpen
  // A cursor left inside would keep it open.
  view.dispatch({ effects: openSetup.of(open), selection: open ? undefined : { anchor: 0 } })
}

/** Draws the given chunks and puts them in place of what was there. */
function redraw(doc: Doc, v: Visual, chunks: Iterable<number>): Visual {
  let { blocks, atoms } = v
  const { scan: { chunks: all, starts }, selection, context, setupOpen } = v
  const wanted = [...new Set(chunks)].filter(i => i >= 0 && i < all.length).sort((a, b) => a - b)
  // Neighbouring chunks are replaced in one go.
  for (let i = 0; i < wanted.length; ) {
    let j = i
    while (j + 1 < wanted.length && wanted[j + 1] === wanted[j] + 1) j++
    const from = starts[wanted[i]]
    const isLast = wanted[j] === all.length - 1
    const to = isLast ? doc.length : starts[wanted[j] + 1]
    const text = doc.sliceString(from, to)
    const added: { blocks: Placed<Decoration>[]; atoms: Placed<Decoration>[] } = { blocks: [], atoms: [] }
    for (let n = wanted[i]; n <= wanted[j]; n++) {
      const start = starts[n] - from
      const drawing = decorate(text.slice(start, start + all[n].length), all[n], starts[n], selection, context, setupOpen, toggleSetup)
      for (const d of drawing.blocks) added.blocks.push(d)
      for (const d of drawing.atoms) added.atoms.push(d)
    }
    const filter = (at: number) => at < from || (at >= to && !isLast)
    blocks = blocks.update({ filterFrom: from, filterTo: to, filter, add: added.blocks, sort: true })
    atoms = atoms.update({ filterFrom: from, filterTo: to, filter, add: added.atoms, sort: true })
    i = j + 1
  }
  return { ...v, blocks, atoms }
}
const everything = (doc: Doc, v: Visual) => redraw(doc, { ...v, blocks: Decoration.none, atoms: Decoration.none }, v.scan.chunks.keys())

/** Chunks whose look can depend on this selection: those its ends are in or next to. */
function* around(s: Scan, selection: readonly Selection[]) {
  for (const { from, to } of selection) for (const pos of from === to ? [from] : [from, to]) {
    const i = indexAt(s, pos)
    yield i
    if (s.starts[i] === pos) yield i - 1
  }
}

export const visualField = StateField.define<Visual>({
  create(state) {
    const v: Visual = { scan: scan(state.doc.toString()), blocks: Decoration.none, atoms: Decoration.none, context: state.facet(startContext), setupOpen: false, held: false, selection: selectionOf(state) }
    return everything(state.doc, v)
  },
  update(old, tr) {
    let v = old
    let all = false
    for (const e of tr.effects) {
      if (e.is(setContext)) { v = { ...v, context: e.value }; all = true }
      else if (e.is(openSetup)) { v = { ...v, setupOpen: e.value }; all = true }
      else if (e.is(hold)) v = { ...v, held: e.value }
    }
    if (tr.docChanged) v = { ...v, held: false }
    const selection = v.held ? v.selection : selectionOf(tr.state)
    const isMoved = selection.length !== v.selection.length || selection.some((r, i) => r.from !== v.selection[i].from || r.to !== v.selection[i].to)
    if (!tr.docChanged) {
      if (all) return everything(tr.state.doc, { ...v, selection })
      if (!isMoved) return v
      return redraw(tr.state.doc, { ...v, selection }, [...around(v.scan, v.selection), ...around(v.scan, selection)])
    }
    let [from, toA, toB] = [Infinity, 0, 0]
    tr.changes.iterChangedRanges((fromA, endA, _, endB) => { from = Math.min(from, fromA); toA = Math.max(toA, endA); toB = Math.max(toB, endB) })
    const read = rescan(v.scan, tr.state.doc.toString(), from, toA, toB)
    const before = v.selection.map(r => ({ from: tr.changes.mapPos(r.from, -1), to: tr.changes.mapPos(r.to, 1) }))
    v = { ...v, scan: read.scan, selection }
    if (all) return everything(tr.state.doc, v)
    v = { ...v, blocks: v.blocks.map(tr.changes), atoms: v.atoms.map(tr.changes) }
    const dirty = new Set([...around(v.scan, before), ...around(v.scan, selection)])
    for (let i = read.first; i <= read.last; i++) dirty.add(i)
    return redraw(tr.state.doc, v, dirty)
  },
  provide: field => [
    EditorView.decorations.from(field, v => v.blocks),
    EditorView.atomicRanges.of(view => view.state.field(field, false)?.atoms ?? RangeSet.empty),
  ],
})

/** Everything in a range except what the field already holds. */
export function inlineIn(state: EditorState, ranges: readonly { from: number; to: number }[]): DecorationSet {
  const { scan: s, selection, context, setupOpen } = state.field(visualField)
  const found: Placed<Decoration>[] = []
  let done = -1
  for (const { from, to } of ranges) {
    for (let i = Math.max(done + 1, indexAt(s, from)); i < s.chunks.length && s.starts[i] <= to; done = i++) {
      const start = s.starts[i]
      for (const d of decorate(state.sliceDoc(start, start + s.chunks[i].length), s.chunks[i], start, selection, context, setupOpen, toggleSetup).inline) found.push(d)
    }
  }
  return Decoration.set(found, true)
}

const onScreen = ViewPlugin.fromClass(class {
  inline: DecorationSet
  constructor(view: EditorView) { this.inline = inlineIn(view.state, view.visibleRanges) }
  update(u: ViewUpdate) {
    if (u.docChanged || u.viewportChanged || u.startState.field(visualField, false) !== u.state.field(visualField)) this.inline = inlineIn(u.state, u.view.visibleRanges)
  }
}, { decorations: v => v.inline })

/** Vim calls its deletions typing, so a change is judged by what it does. */
export function onlyRemoves(tr: Transaction): boolean {
  let removes = true
  tr.changes.iterChanges((_a, _b, _c, _d, inserted) => { if (inserted.length) removes = false })
  return removes
}
/**
 * A change that would take part of something shown as a whole first shows its source instead. Without this, deleting a
 * word or a line from outside could leave half a command behind. Typing over a selection is safe, as that shows what it
 * cuts, and so is whatever comes with `filter: false`: undo, changes on disk and the commands of this editor.
 */
const guard = EditorState.transactionFilter.of((tr: Transaction): TransactionSpec | readonly TransactionSpec[] => {
  if (!tr.docChanged || (tr.isUserEvent('input') && !onlyRemoves(tr))) return tr
  const { blocks } = tr.startState.field(visualField)
  let at = -1
  let isSetup = false
  tr.changes.iterChangedRanges((from, to) => {
    if (at >= 0 || from === to) return
    // A long deletion only ever cuts something at its ends.
    const inline = inlineIn(tr.startState, [{ from, to: from }, { from: to, to }])
    for (const set of [blocks, inline]) set.between(from, to, (a, b, deco) => {
      const hidden = deco.spec.hidden as Hidden | undefined
      if (!hidden || at >= 0) return
      const first = a - hidden.before
      const last = b + hidden.after
      if (a < to && b > from && !(from <= first && to >= last)) {
        at = tr.startState.selection.main.head <= first ? first : last
        isSetup = !!hidden.setup
        return false
      }
    })
  })
  if (at < 0) return tr
  return { selection: { anchor: at }, effects: isSetup ? openSetup.of(true) : [], scrollIntoView: true, userEvent: 'select' }
})

/** Before a bullet and after it look the same, so the cursor only stops after it. The same goes for hidden indentation. */
const settle = EditorState.transactionFilter.of(tr => {
  if (tr.docChanged || !tr.selection) return tr
  const { atoms, scan: s, setupOpen } = tr.startState.field(visualField)
  const isFolded = !(tr.effects.find(e => e.is(openSetup))?.value ?? setupOpen)
  let isChanged = false
  const ranges = tr.selection.ranges.map((r, i) => {
    let { head } = r
    atoms.between(head, head, (from, to) => {
      if (r.head >= to || tr.startState.doc.lineAt(from).from !== from) return
      const isLeaving = r.head === from && tr.startState.selection.ranges[i]?.head === to && tr.isUserEvent('select') && !tr.isUserEvent('select.pointer')
      head = isLeaving && from > 0 ? from - 1 : to
      return false
    })
    // Text typed at the edge of the folded preamble would become part of it.
    if (isFolded && s.chunks[0].length >= head) for (const { kind, from, to } of s.chunks[0].nodes) {
      if (kind !== 'setup' || (head !== from && head !== to)) continue
      const old = tr.startState.selection.ranges[i]?.head ?? 0
      head = old > to && from > 0 ? from - 1 : Math.min(to + 1, tr.startState.doc.length)
    }
    if (head === r.head) return r
    isChanged = true
    return r.empty ? EditorSelection.cursor(head) : EditorSelection.range(r.anchor, head)
  })
  return isChanged ? [tr, { selection: EditorSelection.create(ranges, tr.selection.mainIndex), sequential: true }] : tr
})

export const drawing = (context: Context) => [startContext.of(context), visualField, onScreen, guard, settle]
