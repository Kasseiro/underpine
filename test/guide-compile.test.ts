import { execFile } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { expect, it } from 'vitest'
import { entries, type Entry } from '../shared/guide/index.ts'
import { parseBibLog, parseLog } from '../shared/log.ts'
import type { Issue } from '../shared/types.ts'
import { addToPreamble, loadedPackages, planFor } from '../shared/preamble.ts'
import { hasTex } from './compile.helper.ts'

const folder = mkdtempSync(join(process.env.UNDERPINE_TEST_HOME!, 'guide-'))
const run = promisify(execFile)
const options = { cwd: folder, env: { ...process.env, max_print_line: '10000' }, timeout: 60_000, maxBuffer: 1e8 }
const bib = entries.filter(e => e.place === '.bib file')

let count = 0
let free = 6
const waiting: (() => void)[] = []
/** Compiles a document, a few at a time, and returns its problems. */
async function compile(source: string, engine = 'pdflatex', passes = 1) {
  while (!free) await new Promise<void>(go => waiting.push(go))
  free--
  const name = `doc${++count}`
  try {
    writeFileSync(join(folder, `${name}.tex`), source)
    while (passes--) await run(engine, [engine === 'pdflatex' ? '-draftmode' : '-no-pdf', '-interaction=nonstopmode', '-file-line-error', '-no-shell-escape', name], options).catch(() => {})
    const log = await readFile(join(folder, `${name}.log`), 'utf8')
    // TeX leaves out a letter that the font lacks and says so only here.
    const lost = [...log.matchAll(/^Missing character: (?!.*nullfont).*/gm)].map(([message]): Issue => ({ level: 'error', message }))
    return [...parseLog(log), ...lost]
  } finally {
    free++
    waiting.shift()?.()
  }
}
const errorsIn = async (source: string, engine?: string) => (await compile(source, engine)).filter(i => i.level === 'error')

const end = '\\end{document}'
const empty = (documentClass: string) => `\\documentclass{${documentClass}}\n\n\\begin{document}\n${end}\n`
/** Adds what a page needs the way the app does, or null when it does not go with what is there. */
function withNeeds(source: string, entry: Entry) {
  const plan = planFor(entry, loadedPackages(new Map([['main.tex', source]]), 'main.tex'))
  return plan.clash || plan.already.length ? null : addToPreamble(source, plan.loads, plan.lines)
}
const classOf = (e: Entry) => e.classes?.[0] ?? 'article'
const tested = entries.filter(e => e.code && !e.untested && e.place !== '.bib file')

it.skipIf(!hasTex)('compiles every example that goes in the text, with only the packages it names', { timeout: 120_000 }, async () => {
  const groups = Map.groupBy(tested.filter(e => !e.place), e => [classOf(e), ...(e.needs ?? [])].join())
  const problems = await Promise.all([...groups.values()].map(async group => {
    let source = empty(classOf(group[0]))
    for (const e of group) source = withNeeds(source, e)!
    let text = source.slice(0, source.lastIndexOf(end))
    const starts = group.map(e => {
      const line = text.split('\n').length
      text += `${e.maths ? `$${e.code}$` : `{${e.code}\n}`}\n${classOf(e) === 'beamer' ? '' : '\\clearpage'}\n`
      return line
    })
    return (await errorsIn(text + end)).map(i => `${group[starts.findLastIndex(s => s <= (i.line ?? 0))]?.id ?? group[0].id}: ${i.message}`)
  }))
  expect(problems.flat()).toEqual([])
})

it.skipIf(!hasTex)('compiles every example for the preamble, added the way the app adds it', { timeout: 120_000 }, async () => {
  const documents: { source: string; ids: string[]; about: string }[] = []
  for (const e of tested.filter(e => e.place === 'preamble')) {
    const about = `${classOf(e)} ${e.engine ?? 'pdflatex'}`
    // A few at a time, so that a problem is easy to place.
    const fits = documents.find(d => {
      if (d.about !== about || d.ids.length > 5) return false
      const next = withNeeds(d.source, e)
      if (!next || next === d.source) return false
      d.source = next
      d.ids.push(e.id)
      return true
    })
    if (!fits) documents.push({ source: withNeeds(empty(classOf(e)), e)!, ids: [e.id], about })
  }
  const problems = await Promise.all(documents.map(async ({ source, ids, about }) => {
    const text = about.startsWith('beamer') ? '\\begin{frame}{A}Text\\end{frame}' : '\\section{A} Text $x$'
    return (await errorsIn(source.replace(end, () => `${text}\n${end}`), about.split(' ')[1])).map(i => `${ids.join(', ')}: ${i.message}`)
  }))
  expect(problems.flat()).toEqual([])
})

it.skipIf(!hasTex)('compiles every complete document', { timeout: 120_000 }, async () => {
  const problems = await Promise.all(tested.filter(e => e.place === 'whole file').map(async e => (await errorsIn(e.code!, e.engine)).map(i => `${e.id}: ${i.message}`)))
  expect(problems.flat()).toEqual([])
})

it.skipIf(!hasTex)('explains the errors that its wrong examples give', { timeout: 120_000 }, async () => {
  const problems = await Promise.all(entries.filter(e => e.wrong).map(async e => {
    const source = e.wrong!.includes('\\documentclass') ? e.wrong! : `\\documentclass{article}\n\\begin{document}\n${e.wrong}\n${end}\n`
    const messages = (await compile(source, 'pdflatex', e.group === 'Warnings' ? 2 : 1)).map(i => i.message)
    return messages.some(m => e.matches!.test(m)) ? [] : [`${e.id}: ${messages.join(' / ')}`]
  }))
  expect(problems.flat()).toEqual([])
})

it.skipIf(!hasTex)('has entries for a .bib file that Biber accepts', { timeout: 120_000 }, async () => {
  writeFileSync(join(folder, 'all.bib'), bib.map(e => e.code).join('\n'))
  writeFileSync(join(folder, 'all.tex'), `\\documentclass{article}\\usepackage{biblatex}\\addbibresource{all.bib}\\begin{document}\\nocite{*}\\printbibliography${end}`)
  const tex = () => run('pdflatex', ['-interaction=nonstopmode', '-file-line-error', '-no-shell-escape', 'all'], options)
  await tex()
  await run('biber', ['all'], options).catch(() => {})
  expect(parseBibLog(await readFile(join(folder, 'all.blg'), 'utf8'))).toEqual([])
  await tex()
  await tex()
  expect(parseLog(await readFile(join(folder, 'all.log'), 'utf8')).filter(i => i.level !== 'layout' && !/rerun/i.test(i.message))).toEqual([])
})
