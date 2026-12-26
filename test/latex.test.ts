import { expect, it } from 'vitest'
import { countWords, indexSources, outline } from '../shared/latex.ts'
import { parseLog } from '../shared/log.ts'

it('finds citations and labels with their lines', () => {
  const i = indexSources([['a.tex', '\\section{A}\\label{s:a}\n% \\cite{no}\n50\\% \\autocite[see][p.~3]{x, y}\n\\citestyle{foo}\\nocite{*}\n\\newcommand{\\q}[1]{\\cite{#1}}']])
  expect(i.labels).toEqual([{ name: 's:a', path: 'a.tex', line: 1 }])
  expect(i.citations).toEqual([{ name: 'x', path: 'a.tex', line: 3 }, { name: 'y', path: 'a.tex', line: 3 }])
  expect(i.citesAll).toBe(true)
})
it('builds one outline across files, even when they include each other', () => {
  const s = new Map([['main.tex', '\\section{One \\emph{x}}\n\\input{c/two}\n\\section*{Three}'], ['c/two.tex', '\\subsection[short]{Two}\\input{main}'], ['z.tex', '\\section{Unused}']])
  expect(outline(s, 'main.tex').map(h => [h.title, h.level, h.path, h.line])).toEqual([['One x', 2, 'main.tex', 1], ['Two', 3, 'c/two.tex', 1], ['Three', 2, 'main.tex', 3]])
})
it('counts only words a reader sees', () => {
  expect(countWords('\\documentclass{article}\\begin{document}\\section{Two words} It\'s \\textbf{very} good \\cite{abc} % no\n\\end{document}')).toBe(5)
})
it('reads errors, warnings and boxes from a log', () => {
  const log = `(./main.tex (/usr/share/x.sty) (./ch/one.tex
./ch/one.tex:4: Undefined control sequence.
l.4 Some \\foo
              bar

LaTeX Warning: Citation 'zz' on page 1 undefined on input line 9.

Overfull \\hbox (12.0pt too wide) in paragraph at lines 12--14
[]\\OT1/cmr/m/n/10 text (./nope.tex

) 
Package hyperref Warning: Token not allowed
(hyperref)                removing it on input line 30.
)`
  expect(parseLog(log)).toEqual([
    { level: 'error', message: 'Undefined command \\foo', file: 'ch/one.tex', line: 4, detail: 'Some \\foo' },
    { level: 'warning', message: "Citation 'zz' on page 1 undefined.", file: 'ch/one.tex', line: 9 },
    { level: 'layout', message: 'Overfull \\hbox (12.0pt too wide)', file: 'ch/one.tex', line: 12 },
    { level: 'warning', message: 'Token not allowed removing it.', file: 'main.tex', line: 30 },
  ])
})
