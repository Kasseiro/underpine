import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { explain } from '../shared/guide/errors.ts'
import { entries } from '../shared/guide/index.ts'
import { nearly, search } from '../shared/guide/search.ts'
import { addToPreamble, fitExample, inMaths, loadedPackages, planFor, whyNot } from '../shared/preamble.ts'

const find = (id: string) => entries.find(e => e.id === id)!
const first = (query: string) => search(entries, query)[0]?.id
const loaded = (main: string, others: Record<string, string> = {}) => loadedPackages(new Map(Object.entries({ 'main.tex': main, ...others })), 'main.tex')

it('has pages with their own ids, links that lead somewhere, and something to say', () => {
  const ids = entries.map(e => e.id)
  expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([])
  expect(entries.flatMap(e => (e.see ?? []).filter(id => id === e.id || !ids.includes(id)).map(id => `${e.id} -> ${id}`))).toEqual([])
  expect(entries.filter(e => !e.symbol && (!e.text || e.text.split('`').length % 2 === 0)).map(e => e.id)).toEqual([])
  expect(entries.filter(e => e.untested).map(e => e.id)).toEqual(['external-references', 'listing-file', 'minted', 'include-files', 'subfiles', 'pkg-minted'])
})
const table = (() => { try { return readFileSync(execFileSync('kpsewhich', ['unicode-math-table.tex'], { encoding: 'utf8' }).trim(), 'utf8') } catch { return '' } })()
it.skipIf(!table)('shows the character that Unicode has for a symbol', () => {
  const known = new Map([...table.matchAll(/^\\UnicodeMathSymbol\{"([0-9A-F]+)\}\{(\\\w+)\s*\}/gm)].map(m => [m[2], String.fromCodePoint(parseInt(m[1], 16))]))
  // The dotless letters are listed there in their slanted maths form.
  const symbols = entries.filter(e => e.symbol && known.has(e.code!) && !/^\\[ij]math$/.test(e.code!))
  expect(symbols.length).toBeGreaterThan(130)
  expect(symbols.filter(e => e.symbol !== known.get(e.code!)).map(e => `${e.code} ${e.symbol} ${known.get(e.code!)}`)).toEqual([])
})

it('finds pages by name, by what they do, by sign and in spite of slips', () => {
  const expected: Record<string, string> = {
    bold: 'bold', '\\textbf': 'bold', 'how do I make text bold': 'bold', 'not equal': 'symbol-neq', '!=': 'symbol-neq', '≠': 'symbol-neq', '\\neq': 'symbol-neq', '->': 'symbol-to', '\\Delta': 'symbol-Delta', '\\delta': 'symbol-delta',
    'undefined control sequence': 'error-undefined-command', '! Undefined control sequence.': 'error-undefined-command', './main.tex:12: Undefined control sequence.': 'error-undefined-command', 'LaTeX Error: File `foo.sty\' not found.': 'error-file-not-found',
    'insert image': 'figure', 'side by side': 'figures-side-by-side', 'table of contents': 'table-of-contents', footnote: 'footnote', 'page margins': 'page-margins', subfigrue: 'figures-side-by-side', bibliograpy: 'biblatex-setup',
    booktabs: 'pkg-booktabs', 'less than or equal': 'symbol-leq', matrix: 'matrix', 'overfull hbox': 'warning-overfull', 'double spacing': 'line-spacing', 'bullet points': 'bullet-list', 'cite several sources': 'cite-several', slides: 'beamer-start', apa: 'apa-style', 'greek letter alpha': 'symbol-alpha',
  }
  expect(Object.fromEntries(Object.keys(expected).map(q => [q, first(q)]))).toEqual(expected)
  expect(search(entries, 'zzzzqqq')).toEqual([])
  expect(search(entries, '   ')).toEqual([])
  for (const q of ['[', '(', '\\', '*+?', '$$', 'a'.repeat(5000)]) expect(() => search(entries, q)).not.toThrow()
  expect([nearly('tabel', 'table'), nearly('tble', 'table'), nearly('table', 'cable'), nearly('table', 'title')]).toEqual([true, true, true, false])
})
it('explains messages as the problems list words them', () => {
  const page = (message: string) => explain(message)?.id
  expect(page('Undefined command \\foo')).toBe('error-undefined-command')
  expect(page("Citation 'x' on page 1 undefined.")).toBe('warning-undefined-citation')
  expect(page("Reference `x' on page 1 undefined.")).toBe('warning-undefined-reference')
  expect(page('Overfull \\hbox (12.0pt too wide)')).toBe('warning-overfull')
  expect(page("File `x.sty' not found.")).toBe('error-file-not-found')
  expect(page("File `x' not found.")).toBe('error-image-not-found')
  expect(page('Something no page is about')).toBeUndefined()
})

it('reads the packages of a project, also from its own styles and by way of others', () => {
  const main = '\\documentclass{article}\n% \\usepackage{no}\n\\usepackage[a={b]}]{amsmath,\n booktabs}\n\\usepackage{mine}\n\\input{setup}\n\\iffalse\\usepackage{off}\\fi\n\\begin{document}\\usepackage{late}\\input{body}\\end{document}'
  const { packages, documentClass } = loaded(main, { 'mine.sty': '\\RequirePackage{pgfplots}', 'setup.tex': '\\usepackage{siunitx}', 'body.tex': '\\usepackage{never}' })
  expect([...packages.keys()].sort()).toEqual(['amsmath', 'array', 'booktabs', 'graphicx', 'mine', 'pgfplots', 'siunitx', 'tikz', 'xcolor'])
  expect([packages.get('booktabs'), packages.get('tikz'), documentClass]).toEqual([{ path: 'main.tex', line: 3 }, null, 'article'])
})
it('adds packages in a safe place and order', () => {
  const add = (text: string, loads: string[], lines?: string) => addToPreamble(text, loads.map(n => `\\usepackage{${n}}`), lines)
  const doc = (preamble: string) => `\\documentclass{article}\n${preamble}\\begin{document}\n\\end{document}\n`
  expect(add(doc('\\usepackage{a} % why\n\n'), ['b'])).toBe(doc('\\usepackage{a} % why\n\\usepackage{b}\n\n'))
  expect(add(doc(''), ['b'])).toBe(doc('\\usepackage{b}\n'))
  expect(add(doc('\\usepackage{a}\n\\usepackage{hyperref}\n\\usepackage{cleveref}\n'), ['b', 'algorithm'])).toBe(doc('\\usepackage{a}\n\\usepackage{b}\n\\usepackage{hyperref}\n\\usepackage{algorithm}\n\\usepackage{cleveref}\n'))
  expect(add(doc('\\usepackage{hyperref}\n\\usepackage{amsmath}\n'), ['amsthm'])).toBe(doc('\\usepackage{hyperref}\n\\usepackage{amsmath}\n\\usepackage{amsthm}\n'))
  // Never inside a condition or a definition.
  expect(add(doc('\\ifx\\a\\b\n\\usepackage{a}\n\\fi\n\\newcommand{\\x}{\\usepackage{y}}\n'), ['b'])).toBe(doc('\\usepackage{b}\n\\ifx\\a\\b\n\\usepackage{a}\n\\fi\n\\newcommand{\\x}{\\usepackage{y}}\n'))
  expect(add('\\documentclass{article}\\begin{document}\\end{document}', ['b'])).toBe('\\documentclass{article}\n\\usepackage{b}\n\\begin{document}\\end{document}')
  expect(add(doc('\\usepackage{a}\n\n'), ['b'], '\\x')).toBe(doc('\\usepackage{a}\n\\usepackage{b}\n\n\\x\n\n'))
  expect([add('\\section{A chapter}', ['b']), add('% \\documentclass{a}\n\\begin{document}', ['b'])]).toEqual([null, null])
})
it('asks only for what is missing, and warns of packages that do not go together', () => {
  const have = loaded('\\documentclass{article}\\usepackage{amsthm,natbib}\\newtheorem{theorem}{Satz}\\usepackage{geometry}\\begin{document}')
  expect(planFor(find('theorem'), have)).toMatchObject({ packages: [], loads: [], lines: '' })
  expect(planFor(find('theorem-numbering'), have).lines).not.toContain('{Theorem}')
  expect(planFor(find('cite-basic'), have)).toMatchObject({ packages: ['biblatex'], clash: ['biblatex', 'natbib'] })
  expect(planFor(find('page-margins'), have)).toMatchObject({ packages: [], already: ['geometry'] })
  expect(planFor(find('tikz-nodes'), have)).toMatchObject({ loads: ['\\usepackage{tikz}'], lines: '\\usetikzlibrary{positioning}' })
})

it('knows where maths is', () => {
  const at = (text: string) => inMaths(text.replace('|', ''), text.indexOf('|'))
  expect(['$a|$', '\\(a|\\)', '\\[ a|', '\\begin{align*} a &= |', '\\begin{equation}\\begin{cases} x|', '$a$ b $|$', '$$|$$'].map(at)).toEqual(Array(7).fill(true))
  expect(['a|', '$a$|', '5\\$ |', '% $\n|', '$a\n\n|', '\\\\[4pt] |', '\\begin{align} a \\end{align}|', '$$a$$|', '\\verb|$|'].map(at)).toEqual(Array(9).fill(false))
})
it('fits an example to the place it goes in', () => {
  const put = (id: string, text: string) => { const at = text.indexOf('|'); const source = text.replace('|', ''); return source.slice(0, at) + fitExample(find(id), source, at) + source.slice(at) }
  expect(put('symbol-neq', 'a | b')).toBe('a $\\neq$ b')
  expect(put('symbol-neq', '$a | b$')).toBe('$a \\neq b$')
  expect(put('matrix', 'So|')).toBe('So\n\\[\n  \\begin{pmatrix}\n    a & b \\\\\n    c & d\n  \\end{pmatrix}\n\\]')
  expect(put('bullet-list', '  |')).toContain('  \\begin{itemize}\n    \\item First')
  expect(put('block-quote', 'a|b')).toBe('a\n\\begin{quote}\n  A longer passage, set apart from the text around it.\n\\end{quote}\nb')
  const doc = '\\documentclass{article}\n\\begin{document}\nText\n\\end{document}\n'
  expect([0, doc.indexOf('Text'), doc.length].map(at => typeof whyNot(find('bold'), 'main.tex', doc, at))).toEqual(['string', 'undefined', 'string'])
  expect([whyNot(find('bold'), 'refs.bib', '', 0), whyNot(find('bib-type-book'), 'main.tex', '', 0), whyNot(find('bib-type-book'), 'refs.bib', '', 0), whyNot(find('bold'), 'part.tex', '', 0)].map(x => typeof x)).toEqual(['string', 'string', 'undefined', 'undefined'])
})
