import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { createApp } from '../server/app.ts'
import { findPandoc } from '../server/markdown.ts'
import { hasTex } from './compile.helper.ts'

const key = 'k'.repeat(43)
const app = await createApp({ key })
afterAll(() => app.close())
const call = (url: string, payload: object) => app.inject({ method: 'POST', url, payload, headers: { host: 'localhost', 'x-underpine-key': key } })
const send = (name: string, files: Record<string, string | Buffer>) =>
  call('/api/import', { name, files: Object.entries(files).map(([name, data]) => ({ name, data: Buffer.from(data).toString('base64') })) })
const folder = (name: string) => join(process.env.UNDERPINE_PROJECTS!, name)
const read = (name: string, file = 'main.tex') => readFileSync(join(folder(name), file), 'utf8')
const hasPandoc = !!await findPandoc()

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
const bib = '@article{knuth, author = {Knuth, Donald},\n title = {Text & my_signs},\n journal = {A \\& B}, year = {1984},\n url = {https://example.com/?a=1&b=2}}\n'
const paper = `---
title: A *paper* & more
author:
  - name: Ada Lovelace
    orcid: 0000
date: 1 May 2026
abstract: Short.
---

# Introduction
As @knuth says [@knuth, p. 3], α ≥ 2 and H<sub>2</sub>O. See @fig:one, @tbl:one, @eq:one and [the end](#the-end).

- a list
- with \`code_x\` and a note[^1]

[^1]: The note.

$$ E = mc^2 $$ {#eq:one}

![A red dot](figures/red%20dot.svg){#fig:one width=50%}

| Name | Number |
|:-----|-------:|
| One  | 1 %    |

: The numbers {#tbl:one}

# The end
\\begin{equation}\\label{raw} x \\end{equation}

![](missing.png)

# References
`

describe('refuses, and leaves nothing behind', () => {
  it.each([
    ['no Markdown file', { 'a.bib': bib }, 400],
    ['two of them', { 'a.md': 'a', 'b.md': 'b' }, 400],
    ['other files', { 'a.md': 'a', '.latexmkrc': 'x' }, 400],
    ['programs', { 'a.md': 'a', 'x.sh': 'x' }, 400],
    ['names that lead elsewhere', { 'a.md': 'a', '../x.bib': bib }, 400],
    ['two files that get the same name', { 'a.md': 'a', 'x y.png': png, 'x-y.png': png }, 400],
    ['text that is not UTF-8', { 'a.md': Buffer.from([0xff, 0xfe, 0x41]) }, 415],
  ])('%s', async (_, files, code) => {
    expect((await send('Refused', files as Record<string, string>)).statusCode).toBe(code)
    expect(existsSync(folder('Refused'))).toBe(false)
  })
  it('project names that lead elsewhere', async () => {
    expect((await send('../Out', { 'a.md': 'a' })).statusCode).toBe(400)
  })
})

describe.skipIf(!hasPandoc)('importing Markdown', () => {
  it('makes a project that reads like one written by hand', async () => {
    expect((await send('Paper', { 'my paper.md': paper, 'refs.bib': bib, 'red dot.png': png })).json()).toEqual({ name: 'Paper' })
    expect(readdirSync(folder('Paper')).sort()).toEqual(['main.tex', 'red-dot.png', 'refs.bib'])
    const tex = read('Paper')
    for (const part of [
      '\\title{A \\emph{paper} \\& more}', '\\author{Ada Lovelace}', '\\date{1 May 2026}', '\\begin{abstract}\nShort.', '\\section{Introduction}\n',
      'As \\textcite{knuth} says \\autocite[', '3]{knuth}, α ≥ 2 and H\\textsubscript{2}O. See Figure~\\ref{fig:one}, Table~\\ref{tbl:one}, Equation~\\ref{eq:one}',
      '\\newunicodechar{α}{\\ensuremath{\\alpha}}', '\\footnote{The note.}', '\\begin{equation}\n  \\label{eq:one}\n  E = mc^2\n\\end{equation}',
      '\\includegraphics[width=0.5\\linewidth]{red-dot.png}\n  \\caption{A red dot}\n  \\label{fig:one}',
      '\\caption{The numbers}\n  \\label{tbl:one}\n  \\begin{tabular}{lr}\n    \\toprule\n    Name & Number \\\\\n    \\midrule\n    One & 1 \\% \\\\\n    \\bottomrule',
      '\\section{The end}\\label{the-end}', '\\begin{equation}\\label{raw} x \\end{equation}', '\\printbibliography',
    ]) expect(tex).toContain(part)
    expect(tex).not.toMatch(/longtable|minipage|tightlist|section\{References/)
    expect(tex.match(/^% - .*/gm)).toEqual([
      '% - Only the names of the authors were kept. Left out: orcid.',
      '% - The picture missing.png was not among the files you chose. Its place is marked in the text.',
    ])
    expect(read('Paper', 'refs.bib')).toBe(bib.replace('Text & my_', 'Text \\& my\\_'))
  })
  it.skipIf(!hasTex)('makes one that compiles without errors', async () => {
    const result = (await call('/api/projects/Paper/compile', { chapter: null })).json()
    expect(result.issues.filter((i: { level: string }) => i.level === 'error')).toEqual([])
    expect(result.status).toBe('ok')
  }, 120_000)
  it('takes a single top heading as the title, and says what it left out', async () => {
    await send('Notes', { 'a.md': '# Title\n\n## 1. One\n\nA line\n- an item\n\n<u>x</u> <span class="y">z</span> @nobody 猫\n\n::: {.warning}\nBe careful.\n:::\n\n## 2. Two\n' })
    const tex = read('Notes')
    expect(tex).toContain('\\title{Title}')
    expect(tex).toContain('\\section{1. One}')
    expect(tex).toContain('\\begin{itemize}\n\\item\n  an item')
    for (const part of ['nobody', '猫', 'warning', 'secnumdepth']) expect(tex.slice(0, tex.indexOf('\\documentclass'))).toContain(part)
  })
  it('does not turn a line of a pandoc text into a list because of how it starts', async () => {
    await send('Wrapped', { 'a.md': 'As [@knuth] says:\n\n![Parts are (a) one and\n(b) two.](x.png)\n', 'x.png': png, 'refs.bib': bib })
    expect(read('Wrapped')).toMatch(/\\caption\{Parts are \(a\) one and\s\(b\) two\.\}/)
  })
  it('never reads other files on the computer', async () => {
    const secret = join(process.env.UNDERPINE_TEST_HOME!, 'config')
    expect((await send('Hostile', { 'a.md': `---\nbibliography: ${secret}\ninclude-before: ${secret}\n---\n![x](${secret}/x.png)\n\n![](http://127.0.0.1:1/x.png)\n` })).statusCode).toBe(200)
    expect(readdirSync(folder('Hostile'))).toEqual(['main.tex'])
    expect(read('Hostile')).toContain('Missing picture')
  })
  it('does not replace a project', async () => {
    expect((await send('Paper', { 'a.md': 'other' })).statusCode).toBe(409)
    expect(read('Paper')).toContain('Ada Lovelace')
  })
  it('leaves nothing behind when pandoc fails', async () => {
    expect((await send('Broken', { 'a.md': '---\ntitle: [\n---\n' })).statusCode).toBe(400)
    expect(existsSync(folder('Broken'))).toBe(false)
    expect(readdirSync(join(process.env.UNDERPINE_CACHE!, 'import'))).toEqual([])
  })
})
