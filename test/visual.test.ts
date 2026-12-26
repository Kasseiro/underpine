import { history, undo } from '@codemirror/commands'
import { EditorState, RangeSet, type TransactionSpec } from '@codemirror/state'
import type { Decoration } from '@codemirror/view'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it, vi } from 'vitest'
import { addLink, backspace, blockPlace, deleteForward, enter, inlineMath, isText, lineBreak, pathAt, setHeading, startOf, toggleList, toggleStyle, type Command } from '../src/visual/commands.ts'
import { citation, definitions, emptyContext } from '../src/visual/context.ts'
import { drawing, hold, inlineIn, openSetup, visualField } from '../src/visual/field.ts'
import { mend } from '../src/visual/mend.ts'
import { readTable, scan, type Node } from '../src/visual/scan.ts'
import { formula, widthOf } from '../src/visual/widgets.ts'

// The widgets import the module that reads the key from the address.
vi.hoisted(() => { Object.assign(globalThis, { location: { hash: '' } }) })

const templates = join(import.meta.dirname, '..', 'templates')
const files = (readdirSync(templates, { recursive: true }) as string[]).filter(f => f.endsWith('.tex')).map(f => readFileSync(join(templates, f), 'utf8'))

/** `|` marks the cursor, or both ends of the selection. */
function stateOf(marked: string) {
  const [a, b, c] = marked.split('|')
  return EditorState.create({ doc: a + (b ?? '') + (c ?? ''), selection: { anchor: a.length, head: c === undefined ? a.length : a.length + b.length }, extensions: [drawing(emptyContext), mend, history()] })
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
it('never throws and never overlaps, for beginnings of the templates', () => {
  for (const file of files) for (let n = 0; n <= file.length; n += 3) check(EditorState.create({ doc: file.slice(0, n), selection: { anchor: Math.max(0, n - 3) }, extensions: drawing(emptyContext) }))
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
      state = state.update({ changes: { from, to, insert: random(4) ? bits[random(bits.length)] : '' }, selection: random(2) ? { anchor: Math.min(from, state.doc.length - (to - from)) } : undefined, filter: false }).state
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
  expect(after('one| two', enter)).toBe('one\n\n|two')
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
  expect(after('\\begin{itemize}\n  \\item one\n  \\item t|wo\n\\end{itemize}\nx', toggleList('itemize'))).toBe('one\n\nt|wo\n\nx')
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
  const quick = (name: string, run: () => void) => {
    const start = performance.now()
    run()
    if (process.env.TIMES) console.log(name.trim(), Math.round(performance.now() - start))
    // They take well under half a second here; without care it was five seconds and more.
    expect(performance.now() - start, name).toBeLessThan(2500)
  }
  for (const bit of ['\\textbf{', '$', '{$', '\\[', '\\begin{align}', '\\begin{tabular}{l}', '\\begin{itemize}', '\\foo[', '`', '\\verb|', '\\begin{tabular}{l} \\end{tabular}', '\\url{', '\\item[', '\\caption{x}', '}', '\\section{x}\n', '\\input{x} ', '% x\n',
    '\\begin{x}\n', '\\lstinline[', '\\verb|a|', '\\begin{itemize}\\item ', ' \n\t', '~', '\\begin', '\\cite{a', '\\label{x}\n'])
    quick(bit, () => { for (const text of [bit.repeat(20_000), `\\textbf{${bit.repeat(20_000)}}`, `\\documentclass{a}\\title{x}${bit.repeat(20_000)}\\begin{document}\n`]) inlineIn(EditorState.create({ doc: text, extensions: drawing(emptyContext) }), [{ from: 0, to: 2000 }]) })
  quick('lines in bold', () => { stateOf(`\\textbf{${'line\n'.repeat(40_000)}}`) })
  quick('titles on one line', () => { stateOf(`\\documentclass{a}\n${'\\title{}'.repeat(40_000)}\n\\begin{document}\n`) })
  for (const bit of [' ', '\\def\\a', '\\def\\a{', '\\newcommand{', '\\def\\a[', '\\newcommand   ']) quick(`macros ${bit}`, () => { definitions(`\\def\\a${bit.repeat(40_000)}`) })
  for (const bit of ['&', '\\hline', 'x\\hline', '\\\\', '% \n', ' ', '\\hline(', '\\cline[', '\\multicolumn{2}{', '{'])
    quick(`table ${bit}`, () => { readTable(`\\begin{tabular}{l}${bit.repeat(60_000)}\\end{tabular}`) })
  expect(definitions(`\\def\\big{${'x'.repeat(200)}}`).macros).toEqual({})
}, 90_000)

const nasty = String.raw`% comment before
\documentclass{article} % class
\usepackage[a4paper]{geometry}
\title{My \emph{title}}
\author{Ann % a note
Other}
\newcommand{\R}{\mathbb{R}}
\begin{document}
\maketitle
Before: \begin{itemize}[label=--] % keep this note
\item
\end{itemize} and after.
\section{One \textbf{two} $x_1$}\label{sec:one}
Text \textbf{aaa $x+y$ cc} and \emph{aaa \textbf{bold words} cc % inner note
more emph} then \footnote{A note with \textbf{bold}.} end % trailing
next line \\
last line of it.

\begin{description}
  \item[Apples] are red
  \item[\textbf{Pears}] are green
    \begin{enumerate}[label=(\alph*)]
      \item inner one

        second paragraph
      \item inner two
    \end{enumerate}
\end{description}
Directly after \textit{one
two} \verb|a $ b| \cite[see][p.~3]{key} \unknown{arg $q$}{other} $a$\ldots
\begin{verbatim}
raw $ { % text

more raw
\end{verbatim}
\begin{theorem}[Name] Statement $\frac{a}{b}$ here
\begin{equation}
  e = mc^2 % why
\end{equation}
goes on\end{theorem}
\begin{figure}
  \centering
  \includegraphics[width=2cm]{pic}
  \caption{A \textbf{caption}}
\end{figure}
\begin{tabular}{l|l} % spec
  a & \textbf{b} \\ \hline
  $c$ & d
\end{tabular}
\begin{itemize}
\item one \item two \begin{itemize} \item deep \end{itemize} \item three
\end{itemize}
Final words
\end{document}
`
const commands: Record<string, Command> = {
  enter, backspace, deleteForward, lineBreak, inlineMath, addLink, bold: toggleStyle('bold'), italic: toggleStyle('italic'),
  section: setHeading('section'), text: setHeading(''), bullets: toggleList('itemize'), numbers: toggleList('enumerate'),
}
/** Braces, dollar signs and environments without a partner. */
function open(text: string): string {
  const code = text.replace(/\\begin\{verbatim\}[\s\S]*?\\end\{verbatim\}|\\verb\|[^|\n]*\||(?<!\\)%.*/g, '')
  let [depth, dollars] = [0, 0]
  const names: string[] = []
  for (const [m, side, name] of code.matchAll(/\\(begin|end)\{([a-z*]+)\}|\\[\s\S]|[{}$]/g)) {
    if (side === 'begin') names.push(name)
    else if (side) { if (names.pop() !== name) return `\\end{${name}}` }
    else if (m === '{') depth++
    else if (m === '}' && --depth < 0) return '}'
    else if (m === '$') dollars++
  }
  return depth ? '{' : dollars % 2 ? '$' : names.join()
}
const words = (text: string) => text.replace(/\\(begin|end)\{\w+\*?\}(\[[^\]\n]*\])?|\\href\{https:\/\/\}|\\[a-zA-Z]+|\\\W/g, '').replace(/[^a-zA-Z0-9]+/g, '')
const printed = (text: string) => words(text.replace(/(?<!\\)%.*/g, ''))
const isOneStep = (before: EditorState, after: EditorState) => {
  let back = after
  undo({ state: after, dispatch: tr => { back = tr.state } })
  return back.doc.eq(before.doc)
}

// FUZZ=1 tries every position, which takes some minutes.
it('keeps every word and every pair whatever the command and wherever the cursor is', () => {
  const step = process.env.FUZZ ? 1 : 29
  const problems = new Map<string, string>()
  const lengths = [0, 1, 6, 17, 140]
  for (const [f, doc] of [nasty, ...files].entries()) {
    const base = EditorState.create({ doc, extensions: [drawing(emptyContext), mend, history()] })
    const [all, seen] = [words(doc), printed(doc)]
    const wasOpen = open(doc)
    for (let at = 0; at <= doc.length; at += f ? step : Math.min(step, 5)) for (const length of lengths) {
      const head = Math.min(doc.length, at + length)
      const state = base.update({ selection: { anchor: at, head } }).state
      const { from, to } = state.selection.main
      const note = (name: string, what: string) => { if (!problems.has(`${name} ${what}`)) problems.set(`${name} ${what}`, `file ${f}: ${JSON.stringify(`${doc.slice(Math.max(0, from - 60), from)}|${doc.slice(from, to)}|${doc.slice(to, to + 40)}`)}`) }
      // Exactly a piece of markup, or part of one in view, is the user's to take away.
      const isProse = /[a-z]{4}/.test(printed(doc.slice(from, to)))
      for (const [name, command] of Object.entries(commands)) {
        const change = command(state)
        if (!change?.changes) continue
        const next = state.update(change).state
        const text = next.doc.toString()
        const takesSelection = from < to && (command === enter || command === lineBreak)
        if (takesSelection && !isProse) continue
        if (takesSelection ? !words(text).startsWith(words(doc.slice(0, from))) || !words(text).endsWith(words(doc.slice(to))) : words(text) !== all) note(name, 'loses words')
        else if (!takesSelection && printed(text) !== seen) note(name, 'hides words in a comment')
        if (open(text) !== wasOpen) note(name, `leaves ${open(text)} open`)
        if (next.selection.main.to > next.doc.length) note(name, 'loses the cursor')
        if (!isOneStep(state, next)) note(name, 'cannot be undone')
      }
      const edits: Record<string, TransactionSpec> = from < to ? { delete: { changes: { from, to }, userEvent: 'delete.selection' }, type: { ...state.replaceSelection('Q'), userEvent: 'input.type' } }
        : { backspace: { changes: { from: Math.max(0, at - 1), to: at }, userEvent: 'delete.backward' } }
      for (const [name, edit] of Object.entries(edits)) {
        const next = state.update(edit).state
        const text = next.doc.toString()
        const inText = [from, to].every(p => pathAt(state, p).every(n => p <= n.from || p >= n.to || (n.node.kind === 'span' && p >= n.start && p <= n.end) || (n.node.kind === 'table' && isText(state, p))))
        if (from < to && inText && isProse) {
          if (/\\documentclass/.test(doc) && !/\\documentclass/.test(text)) note(name, 'loses the setup')
          if (open(text) !== wasOpen) note(name, `leaves ${open(text)} open`)
          if (!printed(text).endsWith(printed(doc.slice(to)))) note(name, 'hides what follows')
        }
        if (!isOneStep(state, next)) note(name, 'cannot be undone')
      }
    }
  }
  expect([...problems].map(p => p.join('\n  ')).join('\n')).toBe('')
}, process.env.FUZZ ? 3_600_000 : 60_000)

/** What an edit made with the keyboard or the mouse turns the text into. */
const edited = (marked: string, insert = '', userEvent = 'delete.selection') => {
  const state = stateOf(marked)
  return markedText(state.update({ ...state.replaceSelection(insert), userEvent }).state)
}
it('takes away only the markup of a list', () => {
  expect(after('Before: \\begin{itemize}\n % keep this note\n \\item |\n\\end{itemize} and after.', enter)).toMatch(/^Before:\s+% keep this note\n[^]*\|[^]* and after\.$/)
  expect(after('\\begin{description}\n  \\item[Apples] are| red\n\\end{description}', toggleList('itemize'))).toBe('\\begin{itemize}\n  \\item[Apples] are| red\n\\end{itemize}')
  expect(after('\\begin{itemize}\n  \\item[Apples] are| red\n\\end{itemize}', toggleList('itemize'))).toBe('\\textbf{Apples} are| red')
  expect(after('one\n\\begin{itemize}\n  \\item t|wo\n\\end{itemize}\nthree', toggleList('itemize'))).toBe('one\n\nt|wo\n\nthree')
  expect(after('\\begin{enumerate}[label=(\\alph*), noitemsep]\n  \\item a|\n\\end{enumerate}', toggleList('itemize'))).toBe('\\begin{itemize}[ noitemsep]\n  \\item a|\n\\end{itemize}')
  expect(after('\\begin{enumerate}[a)]\n  \\item a\n  \\item |\n  \\item b\n\\end{enumerate}', enter)).toBe('\\begin{enumerate}[a)]\n  \\item a\n\\end{enumerate}\n\n|\n\n\\begin{enumerate}[a)]\n  \\item b\n\\end{enumerate}')
  expect(after('\\begin{itemize}\n  \\item |one\n  \\begin{itemize}\n    \\item in\n  \\end{itemize}\n\\end{itemize}', backspace)).toBe('|one\n  \\begin{itemize}\n    \\item in\n  \\end{itemize}')
})
it('ends styling before a break and starts it again after', () => {
  expect(after('\\textbf{one| two}', enter)).toBe('\\textbf{one}\n\n\\textbf{|two}')
  expect(after('\\begin{itemize}\n  \\item \\emph{a \\textbf{b|c}}\n\\end{itemize}', enter)).toBe('\\begin{itemize}\n  \\item \\emph{a \\textbf{b}}\n  \\item \\emph{\\textbf{|c}}\n\\end{itemize}')
  expect(after('\\footnote{one| two}', enter)).toBe(null)
  expect(after('\\begin{proposition}\none| two\n\\end{proposition}', enter)).toBe('\\begin{proposition}\none\n\n|two\n\\end{proposition}')
  expect(after('\\begin{claimed}\none| two\n\\end{claimed}', enter)).toBe('\\begin{claimed}\none\n\n|two\n\\end{claimed}')
})
it('styles around whatever a selection cuts through', () => {
  expect(after('\\textbf{aaa $x|y$ cc|}', toggleStyle('bold'))).toBe('\\textbf{aaa }|$xy$ cc|')
  expect(after('\\emph{aaa \\textbf{b|b} cc|}', toggleStyle('italic'))).toBe('\\emph{aaa }\\textbf{b|b} cc|')
  expect(after('\\author{|Ann % a\nBo|}', toggleStyle('bold'))).toBe('\\author{\\textbf{|Ann} % a\n\\textbf{Bo|}}')
  expect(after('|a $x$ b|', inlineMath)).toBe(null)
})
it('leaves setup, verbatim and comments alone', () => {
  for (const text of ['|\\documentclass{a}\n\\begin{document}\nx', '\\begin{verbatim}\na|b\n\\end{verbatim}', 'a % b|c', '\\[ a|b \\]'])
    for (const [name, command] of Object.entries(commands)) if (!/^(backspace|deleteForward|text)$/.test(name)) expect(after(text, command) ?? text, `${name} in ${text}`).toBe(text)
  const fresh = stateOf('|\\documentclass{a}\n\\begin{document}\n\n\\maketitle\n\\section{One}\n\nHello\n')
  expect(fresh.sliceDoc(startOf(fresh)).startsWith('Hello')).toBe(true)
  expect(after('a|', lineBreak)).toBe('a\\\\\n|')
  expect(after('a|\nb', lineBreak)).toBe('a\\\\\n|b')
  expect(shown(stateOf('\\dag* x |'))).toBe('†* x ')
})
it('keeps markup whole when a selection is deleted or typed over', () => {
  expect(edited('\\textbf{|bold| words}')).toBe('\\textbf{| words}')
  expect(edited('x| y \\textbf{a|b}')).toBe('x|\\textbf{b}')
  expect(edited('\\textbf{a|b} c|d', 'Z', 'input.type')).toBe('\\textbf{aZ|}d')
  expect(edited('\\section{On|e}\n\nText he|re')).toBe('\\section{On|}\n\nre')
  expect(edited('\\begin{itemize}\n  \\item o|ne\n\\end{itemize}\n\nAft|er')).toBe('\\begin{itemize}\n  \\item o|\n\\end{itemize}\ner')
  expect(edited('Te|xt\n\\begin{itemize}\n  \\item one\n  \\item tw|o\n\\end{itemize}')).toBe('Te|\n\\begin{itemize}\n  \\item o\n\\end{itemize}')
  expect(edited('a % no|te\nmo|re')).toBe('a % no|\nre')
  expect(edited('a \\ldots| and |more')).toBe('a \\ldots| more')
  expect(edited('a |\\begin{itemize}|\n\\item b')).toBe('a |\n\\item b')
  expect(edited('|\\documentclass{a}\n\\begin{document}\nAll\n\\end{document}|', 'New', 'input.paste')).toBe('\\documentclass{a}\n\\begin{document}\n\nNew|\n\\end{document}')
  expect(edited('|\\documentclass{a}\n\\begin{document}\nAll|', '\\documentclass{b}', 'input.paste')).toBe('\\documentclass{b}|')
  expect(edited('a % note|\n|b')).toBe('a % note|\n|b')
})
it('steps over the markup of a command instead of cutting into it', () => {
  const press = (marked: string, by: 1 | -1, userEvent = by < 0 ? 'delete.backward' : 'delete.forward') => {
    const state = stateOf(marked)
    const { head } = state.selection.main
    return markedText(state.update({ changes: { from: Math.min(head, head + by), to: Math.max(head, head + by) }, userEvent }).state)
  }
  expect(press('a \\textbf{b}| c', -1)).toBe('a \\textbf{b|} c')
  expect(press('a \\textbf{b|} c', -1)).toBe('a \\textbf{|} c')
  expect(press('a \\textbf{|} c', -1)).toBe('a | c')
  expect(press('a \\textbf{|b} c', -1)).toBe('a |\\textbf{b} c')
  expect(press('a |\\textbf{b} c', 1)).toBe('a \\textbf{|b} c')
  expect(press('a |\\textbf{b} c', 1, 'input.type.compose')).toBe('a \\textbf{|b} c')
  expect(press('a \\text|bf{b} c', 1)).toBe('a \\text|f{b} c')
  expect(after('a |', inlineMath)).toBe('a \\(|\\)')
  expect(press('a \\(|\\)', -1)).toBe('a |')
  expect(edited('\\begin{itemize}|\n\\item a\n\\end{itemize}\n|b')).toBe('\\begin{itemize}|\\item \n\\end{itemize}\nb')
  expect(after('\\begin{itemize}\n\\item |a\n\\end{itemize}', lineBreak)).toBe(null)
})

it('keeps the lines around the text of a document apart', () => {
  const doc = (body: string) => `\\documentclass{a}\n\\begin{document}\n${body}\n\\end{document}\n`
  for (const [text, by, inserted, event] of [[doc('Last|'), 1, '', 'delete.forward'], [doc('Last|'), 1, ' ', 'input.type.compose'], [doc('|First'), -1, '', 'delete.backward'], [doc('Last').replace('\\end', '|\\end'), 1, '', 'delete.forward'], [doc('Last|'), 5, '', undefined]] as const) {
    const state = stateOf(text)
    const { head } = state.selection.main
    expect(markedText(state.update({ changes: { from: Math.min(head, head + by), to: Math.max(head, head + by), insert: inserted }, userEvent: event }).state)).toBe(text)
  }
  // An empty line may go.
  expect(edited(doc('Last|\n|'))).toBe(doc('Last|'))
})
it('puts the cursor back in the text after the keys of Vim', () => {
  // Vim deletes and then puts the cursor where the deletion began.
  const vim = (text: string, from: number, to: number) => {
    const next = stateOf(text).update({ changes: { from, to }, userEvent: 'input.type.compose' }).state
    return markedText(next.update({ selection: { anchor: from } }).state)
  }
  const text = '\\documentclass{a}\n\\title{T}\n\\begin{document}\n\nHello\n\\end{document}\n'
  expect(vim(text.replace('\\title', '|\\title'), 18, text.length)).toMatch(/\\begin\{document\}\n\n\|\n\\end\{document\}\n?$/)
  expect(vim('a |\\textbf{b} c', 2, 3)).toBe('a \\textbf{|b} c')
  expect(vim('a \\textbf{|} c', 10, 12)).not.toContain('{c')
})
it('types %, &, # and _ as characters in running text', () => {
  const type = (marked: string, character = '%', userEvent = 'input.type') => {
    const state = stateOf(marked)
    return markedText(state.update({ ...state.replaceSelection(character), userEvent }).state)
  }
  for (const c of '%&#_') {
    for (const text of ['Costs 5| more', '|', '\\textbf{a|}', '\\section{A | b}', '\\begin{itemize}\n\\item a|\n\\end{itemize}', 'a \\\\|', '$x$ a|', '\\href{http://a}{b|}', '\\footnote{a|', '\\documentclass{a}\n\\title{A|}\n\\begin{document}\n', '\\begin{equation}\nx\n\\end{equation}\na|', '\\begin{frame}{A|}\n\\end{frame}', '\\item[a|']) expect(type(text, c), text).toBe(text.replace('|', `\\${c}|`))
    for (const text of ['$x|$', '$x|', '\\(x|', '\\[x|\\]', '\\begin{align}\n a|\n\\end{align}', '\\begin{align}\n a|', '\\verb+a|+', '\\begin{verbatim}\na|\n\\end{verbatim}', '\\label{a|}', '\\label{a|', '\\ref{a|}', '\\cite[p.|]{a}', '\\cite{a|}', '\\url{a|}', '\\href{a|}{b}', '\\includegraphics{a|}', '\\input{a|}', '% a|', '\\|', '\\documentclass{a}\n\\newcommand{\\b}[1]{|}\n\\begin{document}\n', '\\begin{tabular}{l|l}\na\n\\end{tabular}', '\\newcommand{\\x}[1]{\\textbf{|'])
      if (text.split('|').length === 2) expect(type(text, c), text).toBe(text.replace('|', `${c}|`))
    expect(type('a|', c, 'input.paste')).toBe(`a${c}|`)
  }
  const cell = '\\begin{tabular}{l}\n  a & b| \\\\\n\\end{tabular}'
  expect(type(cell, '&')).toBe(cell.replace('|', '&|'))
  expect(type(cell, '%')).toBe(cell.replace('|', '\\%|'))
  expect(type('\\begin{tikzcd}\n a|\n\\end{tikzcd}', '&')).toContain('a&|')
  const before = stateOf('Costs 5| more')
  const after5 = before.update({ ...before.replaceSelection('%'), userEvent: 'input.type' }).state
  expect(isOneStep(before, after5)).toBe(true)
  expect(markedText(after5.update({ changes: { from: 8, to: 9 }, userEvent: 'delete.backward' }).state)).toBe('Costs 5| more')
})
