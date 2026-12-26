import { expect, it } from 'vitest'
import { chapterOf, countWords, indexSources, outline } from '../shared/latex.ts'
import { parseBibLog, parseLog } from '../shared/log.ts'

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
  expect(countWords('One\\\\[4pt] two \\$5 three $x$ four \\[ y \\] five')).toBe(8)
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

it('understands less common citation commands and ignores verbatim text', () => {
  const text = '\\parencites[1]{a}[2]{b}{c} \\cites(x)(y){d}{e}\\Citet{f}\\Cite{g}\\cite[see {[p. 3]}]{h}\n\\verb|\\cite{no}|\\begin{verbatim}\\cite{no}\n\\end{verbatim}\\begin{comment}\\cite{no}\\end{comment}\\cite{i}\\addbibresource{r.bib}\\bibliography{s,t}'
  const i = indexSources([['a.tex', text]])
  expect(i.citations.map(c => c.name).join('')).toBe('abcdefghi')
  expect(i.citations.at(-1)!.line).toBe(3)
  expect(i.bibFiles).toEqual(['r.bib', 's.bib', 't.bib'])
})
it('reads awkward headings', () => {
  const s = new Map([['m.tex', '\\section[a [b] c]{Long}\\newcommand{\\x}[1]{\\section{#1}}\\section{The $\\alpha$ case}']])
  expect(outline(s, 'm.tex').map(h => h.title)).toEqual(['Long', 'The alpha case'])
})
it('finds the chapter a file belongs to', () => {
  const s = new Map([['m.tex', '\\include{ch/a}\\include{ch/b}'], ['ch/a.tex', ''], ['ch/b.tex', '\\input{fig/x}'], ['fig/x.tex', '\\input{m}']])
  expect([chapterOf(s, 'm.tex', 'fig/x.tex'), chapterOf(s, 'm.tex', 'ch/a.tex'), chapterOf(s, 'm.tex', 'm.tex')]).toEqual(['ch/b', 'ch/a', null])
})
it('names the right command and file in awkward cases', () => {
  const log = '(./main.tex (./my chapter.tex\nLaTeX Warning: Hey on input line 2.\n\n)\n./main.tex:5: Undefined control sequence.\n\\my ->Hello \\oops \n                  \nl.5 \\my\n\n./ch (1).tex:3: Missing $ inserted.\nl.3 x\n)'
  expect(parseLog('(./main.tex\nNo file main.toc.\nNo file b.tex.\n)')).toMatchObject([{ level: 'warning', message: 'The file b.tex was not found.', file: 'main.tex' }])
  // The way TeX Live for Windows writes it.
  expect(parseLog("c:/texlive/tex/babel.sty:44: Package babel Error: Unknown option 'x'.\nC:/Users/a/P/ch/one.tex:4: Hey.\nl.4 Hey", 'C:/Users/a/P')).toMatchObject([
    { message: "Unknown option 'x'.", file: undefined, line: 44 }, { message: 'Hey.', file: 'ch/one.tex', line: 4 },
  ])
  expect(parseLog(log, '', ['main.tex', 'my chapter.tex', 'ch (1).tex'])).toMatchObject([
    { message: 'Hey.', file: 'my chapter.tex', line: 2 }, { message: 'Undefined command \\oops', file: 'main.tex', line: 5 }, { message: 'Missing $ inserted.', file: 'ch (1).tex', line: 3 },
  ])
  expect(parseBibLog("Repeated entry---line 5 of file refs.bib\nERROR - BibTeX subsystem: /tmp/b/r.bib_1.utf8, line 3, syntax error: found x")).toEqual([
    { level: 'error', message: 'Repeated entry.', file: 'refs.bib', line: 5 }, { level: 'error', message: 'Bibliography, line 3: syntax error: found x' },
  ])
})
