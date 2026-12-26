import { EditorState, RangeSet } from '@codemirror/state'
import type { Decoration } from '@codemirror/view'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it, vi } from 'vitest'
import { backspace, blockPlace, deleteForward, enter, inlineMath, setHeading, toggleList, toggleStyle, type Command } from '../src/visual/commands.ts'
import { citation, definitions, emptyContext } from '../src/visual/context.ts'
import { drawing, hold, inlineIn, openSetup, visualField } from '../src/visual/field.ts'
import { readTable, scan, type Node } from '../src/visual/scan.ts'
import { formula, widthOf } from '../src/visual/widgets.ts'

// The widgets import the module that reads the key from the address.
vi.hoisted(() => { Object.assign(globalThis, { location: { hash: '' } }) })

const templates = join(import.meta.dirname, '..', 'templates')
const files = (readdirSync(templates, { recursive: true }) as string[]).filter(f => f.endsWith('.tex')).map(f => readFileSync(join(templates, f), 'utf8'))

/** `|` marks the cursor, or both ends of the selection. */
function stateOf(marked: string) {
  const [a, b, c] = marked.split('|')
  return EditorState.create({ doc: a + (b ?? '') + (c ?? ''), selection: { anchor: a.length, head: c === undefined ? a.length : a.length + b.length }, extensions: drawing(emptyContext) })
}
const markedText = (state: EditorState) => {
  const { from, to } = state.selection.main
  const text = state.doc.toString()
  return from === to ? `${text.slice(0, from)}|${text.slice(from)}` : `${text.slice(0, from)}|${text.slice(from, to)}|${text.slice(to)}`
}
const after = (marked: string, command: Command) => {
  const state = stateOf(marked)
  const change = command(state)
  return change && markedText(state.update(change).state)
}
const decorations = (state: EditorState) => {
  const found: { from: number; to: number; deco: Decoration }[] = []
  const all = inlineIn(state, [{ from: 0, to: state.doc.length }])
  for (const at = RangeSet.iter([state.field(visualField).blocks, all]); at.value; at.next()) found.push({ from: at.from, to: at.to, deco: at.value })
  return found
}
/** The text as shown: hidden source left out, widgets by their text. */
const shown = (state: EditorState) => {
  let text = ''
  let at = 0
  for (const { from, to, deco } of decorations(state)) {
    if (!deco.spec.widget && !('block' in deco.spec) && !(from < to && deco.spec.class === undefined)) continue
    if (deco.spec.class) continue
    text += state.sliceDoc(at, Math.max(at, from)) + (deco.spec.widget?.text ?? (deco.spec.widget ? '▢' : ''))
    at = Math.max(at, to)
  }
  return text + state.sliceDoc(at)
}
function check(state: EditorState) {
  let last = -1
  let until = 0
  for (const { from, to, deco } of decorations(state)) {
    expect(from).toBeGreaterThanOrEqual(last)
    expect(to).toBeLessThanOrEqual(state.doc.length)
    last = from
    if (deco.spec.class !== undefined || from === to) continue
    expect(from).toBeGreaterThanOrEqual(until)
    until = to
    if (deco.spec.block) {
      expect(state.doc.lineAt(from).from).toBe(from)
      expect(state.doc.lineAt(to).to).toBe(to)
    }
  }
}
const kinds = (text: string) => {
  const list = (nodes: Node[]): string[] => nodes.flatMap(n => (n.kind === 'indent' ? [] : [n.kind === 'span' ? n.name : n.kind, ...list(n.children)]))
  return scan(text).chunks.flatMap(c => list(c.nodes)).join(' ')
}

it('reads running text, comments, maths and verbatim', () => {
  expect(kinds('a \\textbf{b \\emph{c}} 50\\% -- ``x\'\'~y % $no$ \\textbf{no}\n$a \\$ b$ \\(c\\)')).toBe('bold italic char char char char char comment math math')
  expect(kinds('\\verb|$%\\emph{|\\url{http://a/%20#x} \\begin{verbatim}\n$ % \\section{no}\n\n\\end{verbatim}\n$x$')).toBe('code link verbatim math')
  expect(kinds('$a % $ }\n + b$ and $c$')).toBe('math math')
  expect(kinds('\\[ a \\\\[2pt] b % \\]\n \\] \\begin{align*} a &= b \\\\ \\end{align*}')).toBe('math math')
  expect(kinds('\\parencites[1]{a}[2]{b} \\eqref{c} \\foo[x]{y} \\\'{e}\\ss{} \\LaTeX')).toBe('cite ref source char char char')
})
it('leaves malformed text as it is', () => {
  for (const text of ['\\', '$', '$$', '\\textbf{', '\\textbf', '}', '\\begin', '\\begin{', '\\begin{itemize', '\\end{itemize}', '\\item', '\\[', '\\verb', '\\verb|', '{$}', '\\cite[', '\\cite[]{', '% ', '\\begin{verbatim}', '\\begin{tabular}{l} a &', '\\"', '\\section{\n\n}', '``', '\\begin{}', '\\\r', '\\documentclass', '\\documentclass{a}\n\\title{', '\\begin{document}'])
    for (const around of [text, `a\n${text}\n\nb`, text + text, `\\emph{${text}}`]) {
      const state = EditorState.create({ doc: around, extensions: drawing(emptyContext) })
      check(state)
      for (let at = 0; at <= state.doc.length; at++) check(state.update({ selection: { anchor: at } }).state)
    }
  expect(kinds('$a\n\n\\textbf{b} \\begin{align} c\n\nd')).toBe('bold source')
})
it('joins lines of a paragraph, and nothing else', () => {
  expect(shown(stateOf('one\n  two\n% note\nthree \\\\\nfour\n\n\\section{A}\n\\label{a}\nfive\n\\begin{equation}\n x\n\\end{equation}\nsix|')))
    .toBe('one two\n% note\nthree ↵\nfour\n\nA a\nfive\n▢\nsix')
})
it('never throws and never overlaps, for every beginning of the templates', () => {
  for (const file of files) for (let n = 0; n <= file.length; n++) check(EditorState.create({ doc: file.slice(0, n), selection: { anchor: Math.max(0, n - 3) }, extensions: drawing(emptyContext) }))
}, 60_000)

it('gives the same result when reading again after an edit as when reading afresh', () => {
  const bits = ['\\begin{itemize}\n', '\\item a\n', '\\end{itemize}\n', '\n\n', '$', '{', '}', '%', '\\textbf{x}', '\\begin{verbatim}\n', '\\end{verbatim}\n', '\\section{T}\n\\label{t}\n', 'words here', '\n', '\\begin{tabular}{l}a\\\\', '\\end{tabular}', '\\begin{document}\n', '\\documentclass{a}\n', '\\[ x\n', '\\]', '  ', '\\title{Q}\n', '\\begin{equation}', '\\end{equation}']
  let seed = 7
  const random = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n) }
  for (let round = 0; round < 40; round++) {
    let state = EditorState.create({ doc: round % 2 ? files[round % files.length] : '', extensions: drawing(emptyContext) })
    for (let step = 0; step < 60; step++) {
      const from = random(state.doc.length + 1)
      const to = random(3) ? from : Math.min(state.doc.length, from + random(30))
      state = state.update({ changes: { from, to, insert: random(4) ? bits[random(bits.length)] : '' }, selection: random(2) ? { anchor: Math.min(from, state.doc.length - (to - from)) } : undefined }).state
      check(state)
      const fresh = scan(state.doc.toString())
      const { scan: kept } = state.field(visualField)
      expect(kept.starts).toEqual(fresh.starts)
      expect(kept.chunks).toEqual(fresh.chunks)
      const redrawn = EditorState.create({ doc: state.doc, selection: state.selection, extensions: drawing(emptyContext) })
      const plainly = (s: EditorState) => decorations(s).map(d => `${d.from}-${d.to} ${d.deco.spec.class ?? d.deco.spec.widget?.text ?? d.deco.spec.block ?? ''}`).sort()
      expect(plainly(state)).toEqual(plainly(redrawn))
    }
  }
}, 60_000)

it('shows the source of what the cursor touches, and of nothing else', () => {
  expect(shown(stateOf('a \\textbf{b} \\emph{c} |'))).toBe('a b c ')
  expect(shown(stateOf('a \\textbf{b}| \\emph{c}'))).toBe('a \\textbf{b} c')
  // Selecting inside or all around leaves the markup out of sight; cutting through it does not.
  expect(shown(stateOf('a \\textbf{|b|} c'))).toBe('a b c')
  expect(shown(stateOf('|a \\textbf{b} c|'))).toBe('a b c')
  expect(shown(stateOf('|a \\textbf{b|b} c'))).toBe('a \\textbf{bb} c')
  expect(shown(stateOf('\\textbf{} \\foo{x} |'))).toBe('\\textbf{} \\foo{x} ')
  const held = stateOf('a \\textbf{b} |').update({ effects: hold.of(true) }).state.update({ selection: { anchor: 10 } }).state
  expect(shown(held)).toBe('a b ')
  expect(shown(held.update({ effects: hold.of(false) }).state)).toBe('a \\textbf{b} ')
})
it('folds the preamble but shows the title', () => {
  const text = '\\documentclass{article}\n\\usepackage{x}\n\\title{My \\emph{title}}\n\\newcommand{\\a}{b}\n\\begin{document}\n\nHello|'
  expect(shown(stateOf(text))).toBe('Document setup, 5 lines\nMy title\n\n\nHello')
  expect(shown(stateOf(text).update({ effects: openSetup.of(true) }).state)).toContain('\\usepackage{x}')
  // A jump into it opens it, and so does an attempt to delete from its edge.
  expect(shown(stateOf(text).update({ selection: { anchor: 30 } }).state)).toContain('\\usepackage{x}')
  const edge = stateOf(text).update({ selection: { anchor: 0 } }).state
  const kept = edge.update({ changes: { from: 0, to: 1 }, userEvent: 'delete.forward' }).state
  expect(kept.doc.toString()).toBe(edge.doc.toString())
  expect(kept.field(visualField).setupOpen).toBe(true)
})
it('does not delete half of something hidden', () => {
  const state = stateOf('text| more $x + y$ end')
  const next = state.update({ changes: { from: 4, to: 14 }, userEvent: 'delete.forward' }).state
  expect(next.doc.toString()).toBe(state.doc.toString())
  expect(shown(next)).toContain('$x + y$')
  expect(state.update({ changes: { from: 4, to: 17 }, userEvent: 'delete.forward' }).state.doc.toString()).toBe('text end')
})

it('switches bold on and off', () => {
  const bold = toggleStyle('bold')
  expect(after('a |b c| d', bold)).toBe('a \\textbf{|b c|} d')
  expect(after('a \\textbf{|b c|} d', bold)).toBe('a |b c| d')
  expect(after('a |\\textbf{b c}| d', bold)).toBe('a |b c| d')
  expect(after('\\textbf{a |b| c}', bold)).toBe('\\textbf{a }|b|\\textbf{ c}')
  expect(after('|a \\textbf{b} c|', bold)).toBe('\\textbf{|a b c|}')
  expect(after('|one\n\ntwo|', bold)).toBe('\\textbf{|one}\n\n\\textbf{two|}')
  expect(after('\\begin{itemize}\n  \\item |one\n  \\item two|\n\\end{itemize}', bold)).toBe('\\begin{itemize}\n  \\item \\textbf{|one}\n  \\item \\textbf{two|}\n\\end{itemize}')
  expect(after('\\section{|One|}', bold)).toBe('\\section{\\textbf{|One|}}')
  expect(after('a $x| + y$ b|', bold)).toBe('a \\textbf{|$x + y$ b|}')
  expect(after('a |b', bold)).toBe('a \\textbf{|}b')
  expect(after('a \\textbf{b|} c', bold)).toBe('a \\textbf{b}| c')
  expect(after('a \\textbf{|} c', bold)).toBe('a | c')
  expect(after('\\textit{a|b}', toggleStyle('italic'))).toBe('a|b')
})
it('handles Enter and Backspace in lists', () => {
  const list = (body: string) => `\\begin{itemize}\n${body}\n\\end{itemize}`
  expect(after(list('  \\item one|'), enter)).toBe(list('  \\item one\n  \\item |'))
  expect(after(list('  \\item one| two'), enter)).toBe(list('  \\item one\n  \\item |two'))
  expect(after(list('  \\item one\n  \\item |'), enter)).toBe(list('  \\item one') + '\n\n|')
  expect(after(list('  \\item |'), enter)).toBe('|')
  expect(after(list('  \\item a\n  \\item |\n  \\item b'), enter)).toBe(`${list('  \\item a')}\n\n|\n\n${list('  \\item b')}`)
  expect(after(list(`  \\item a\n  \\begin{enumerate}\n    \\item b\n    \\item |\n  \\end{enumerate}`), enter)).toBe(list(`  \\item a\n  \\begin{enumerate}\n    \\item b\n  \\end{enumerate}\n  \\item |`))
  expect(after(list('  \\item one\n  \\item |two'), backspace)).toBe(list('  \\item one|two'))
  expect(after(list('  \\item |one\n  \\item two'), backspace)).toBe(`|one\n\n${list('  \\item two')}`)
  expect(after(list('  \\item |one'), backspace)).toBe('|one')
  expect(after(list('  \\item |'), backspace)).toBe('|')
  expect(after(list('  \\item one|\n  \\item two'), deleteForward)).toBe(list('  \\item one|two'))
})
it('keeps the cursor out of the space before a bullet', () => {
  const state = stateOf('\\begin{itemize}\n  \\item one|\n  \\item two\n\\end{itemize}')
  const line = state.doc.line(3)
  expect(state.update({ selection: { anchor: line.from } }).state.selection.main.head).toBe(line.from + 8)
  const at = state.update({ selection: { anchor: line.from + 8 } }).state
  expect(at.update({ selection: { anchor: line.from }, userEvent: 'select' }).state.selection.main.head).toBe(line.from - 1)
})
it('starts new paragraphs with a blank line', () => {
  expect(after('one| two', enter)).toBe('one\n\n| two')
  expect(after('one\n\n|', enter)).toBe('one\n\n\n|')
  expect(after('\\section{One|}\n\\label{a}\n\nText', enter)).toBe('\\section{One}\n\\label{a}\n\n|\n\nText')
  expect(after('\\begin{equation}\n  a|\n\\end{equation}', enter)).toBe(null)
  expect(after('one % note|', enter)).toBe(null)
  expect(after('one\n  |two', backspace)).toBe('one|two')
})
it('makes headings, lists and maths', () => {
  expect(after('one |two\nthree', setHeading('section'))).toBe('\\section{one |two\nthree}')
  expect(after('\\section*{on|e}', setHeading('subsection'))).toBe('\\subsection*{on|e}')
  expect(after('\\section{on|e}', setHeading(''))).toBe('on|e')
  expect(after('a\n\n|', setHeading('chapter'))).toBe('a\n\n\\chapter{|}')
  expect(after('on|e', toggleList('itemize'))).toBe('\\begin{itemize}\n  \\item on|e\n\\end{itemize}')
  expect(after('|', toggleList('enumerate'))).toBe('\\begin{enumerate}\n  \\item |\n\\end{enumerate}')
  expect(after('\\begin{itemize}\n  \\item on|e\n\\end{itemize}', toggleList('enumerate'))).toBe('\\begin{enumerate}\n  \\item on|e\n\\end{enumerate}')
  expect(after('\\begin{itemize}\n  \\item one\n  \\item t|wo\n\\end{itemize}\nx', toggleList('itemize'))).toBe('one\n\nt|wo\nx')
  expect(after('|one\n\ntwo|', toggleList('itemize'))).toBe('\\begin{itemize}\n  \\item one\n  \\item two|\n\\end{itemize}')
  expect(after('a |x| b', inlineMath)).toBe('a $|x|$ b')
  expect(after('a $x|$ b', inlineMath)).toBe('a x| b')
  expect(blockPlace(stateOf('one|\ntwo\n\nthree'))).toEqual({ from: 7, before: '\n\n', after: '' })
  expect(blockPlace(stateOf('one\n|\ntwo'))).toEqual({ from: 4, before: '\n', after: '\n' })
})
it('reads tables', () => {
  const rows = readTable('\\begin{tabular}{@{}l r p{3cm}}\n\\toprule\nA & \\multicolumn{2}{c}{B \\& C} \\\\ \\midrule % note & x\n{a & b} & 2 & \\verb|&| \\\\[2pt]\n\\bottomrule\n\\end{tabular}')
  expect(rows.map(r => [r.ruled, r.cells.map(c => [c.text, c.columns, c.align])])).toEqual([
    [true, [['A', 1, 'l'], ['B \\& C', 2, 'c']]], [true, [['{a & b}', 1, 'l'], ['2', 1, 'r'], ['\\verb|&|', 1, 'l']]], [true, []],
  ])
  for (const text of ['\\begin{tabular}', '\\begin{tabular}{l} a & \\\\ {', '\\begin{tabularx}{\\linewidth}{lX} a & b \\end{tabularx}', '']) readTable(text)
})
it('collects simple macros and theorem names', () => {
  const { macros, theorems } = definitions('\\newcommand{\\R}{\\mathbb{R}}\n\\renewcommand\\vec[1]{\\mathbf{#1}} % \\newcommand{\\no}{x}\n\\newcommand{\\opt}[2][a]{#1#2}\\DeclareMathOperator*{\\argmax}{arg\\,max}\\def\\x{y}\\newtheorem{thm}[section]{Theorem}\\newcommand{\\bad}{')
  expect(macros).toEqual({ '\\R': '\\mathbb{R}', '\\vec': '\\mathbf{#1}', '\\argmax': '\\operatorname*{arg\\,max}', '\\x': 'y' })
  expect(theorems).toEqual({ thm: 'Theorem' })
})
it('puts citations and formulas into words the reader knows', () => {
  const find = (key: string) => (key === 'k' ? { type: 'article', key, path: 'r.bib', fields: { author: 'Knuth, Donald', year: '1984', title: 'Literate' }, raw: {}, start: 0, end: 0, comments: [] } : undefined)
  expect(citation('autocite', 'k', ['see', 'p.~3'], find).text).toBe('(see Knuth 1984, p. 3)')
  expect(citation('textcite', 'k', [], find).text).toBe('Knuth (1984)')
  expect(citation('cite', 'k,z', [], find)).toMatchObject({ text: '(Knuth 1984; z?)', missing: true })
  expect(formula('align*', 'a &= b \\label{x}')).toBe('\\begin{aligned}a &= b \n\\end{aligned}')
  expect([widthOf('width=0.8\\linewidth'), widthOf('width=\\textwidth'), widthOf('scale=2'), widthOf('height=1cm,width=6cm')]).toEqual(['80%', '100%', '', '6cm'])
})
it('stays fast in long and hostile documents', () => {
  for (const bit of ['\\textbf{', '$', '{$', '\\[', '\\begin{align}', '\\begin{tabular}{l}', '\\begin{itemize}', '\\foo[', '`', '\\verb|', '\\begin{tabular}{l} \\end{tabular}', '\\url{', '\\item[', '\\caption{x}', '}', '\\section{x}\n', '\\input{x} ', '% x\n']) {
    const start = performance.now()
    stateOf(bit.repeat(8000))
    expect(performance.now() - start, bit).toBeLessThan(1500)
  }
}, 40_000)
