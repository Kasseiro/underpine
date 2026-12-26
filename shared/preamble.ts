import { balanced } from './bibtex.ts'
import type { Entry } from './guide/entry.ts'
import { group, resolveInput, withoutComments } from './latex.ts'

/** Packages and classes that load others by themselves. */
const brings: Record<string, string[]> = {
  mathtools: ['amsmath'], amssymb: ['amsfonts'], empheq: ['mathtools', 'amsmath'], physics: ['amsmath'], nicematrix: ['amsmath', 'array'], 'unicode-math': ['fontspec', 'amsmath'],
  tabularx: ['array'], xltabular: ['tabularx', 'longtable', 'array'], makecell: ['array'], siunitx: ['array'], colortbl: ['array'],
  subcaption: ['caption'], tikz: ['graphicx', 'xcolor'], 'tikz-cd': ['tikz', 'graphicx', 'xcolor'], pgfplots: ['tikz', 'graphicx', 'xcolor'], pgfplotstable: ['pgfplots', 'tikz', 'graphicx', 'xcolor', 'array'],
  circuitikz: ['tikz', 'graphicx', 'xcolor'], forest: ['tikz', 'graphicx', 'xcolor'], pgfgantt: ['tikz', 'graphicx', 'xcolor'], chemfig: ['tikz', 'graphicx', 'xcolor'],
  tcolorbox: ['graphicx', 'xcolor'], todonotes: ['tikz', 'graphicx', 'xcolor'], adjustbox: ['graphicx'], rotating: ['graphicx'], pdfpages: ['graphicx'], overpic: ['graphicx'],
  algorithm: ['float'], bookmark: ['hyperref'], minted: ['fancyvrb', 'float', 'xcolor'], changes: ['xcolor', 'ulem', 'todonotes', 'tikz', 'graphicx'],
}
const classBrings: Record<string, string[]> = {
  beamer: ['amsmath', 'amssymb', 'amsthm', 'amsfonts', 'graphicx', 'xcolor', 'hyperref', 'geometry'],
  tikzposter: ['tikz', 'graphicx', 'xcolor', 'geometry'],
  acmart: ['amsmath', 'natbib', 'hyperref', 'graphicx', 'xcolor', 'booktabs', 'caption', 'geometry', 'microtype', 'fancyhdr', 'float', 'comment', 'setspace'],
  elsarticle: ['natbib', 'graphicx'], 'revtex4-2': ['natbib'],
}
const clashes: [string, string][] = [
  ['biblatex', 'natbib'], ['biblatex', 'cite'], ['natbib', 'cite'], ['subcaption', 'subfig'], ['subcaption', 'subfigure'], ['algorithm2e', 'algorithm'], ['algorithm2e', 'algpseudocode'], ['algorithm2e', 'algorithmic'],
  ['algpseudocode', 'algorithmic'], ['titletoc', 'tocloft'], ['fontspec', 'fontenc'], ['fontspec', 'inputenc'],
]
/** How to load a package that needs options. */
const loadLines: Record<string, string> = {
  babel: '\\usepackage[english]{babel}', biblatex: '\\usepackage[backend=biber, style=authoryear]{biblatex}', fontenc: '\\usepackage[T1]{fontenc}', mhchem: '\\usepackage[version=4]{mhchem}', ulem: '\\usepackage[normalem]{ulem}',
}
export const loadLine = (name: string) => loadLines[name] ?? `\\usepackage{${name}}`

/** Packages that have to stand in a certain order; all others share the rank in the middle. */
const ranks: Record<string, number> = { fontenc: 1, inputenc: 1, babel: 2, csquotes: 4, biblatex: 5, varioref: 6, hyperref: 7, bookmark: 8, glossaries: 8, algorithm: 8, cleveref: 9 }
const rank = (name: string) => ranks[name] ?? 3
/** Packages that must follow another one, wherever that is. */
const follows: Record<string, string> = { amsthm: 'amsmath', cleveref: 'amsmath' }

interface Load { names: string[]; start: number; end: number; plain: boolean }
interface Preamble { documentClass: string; classEnd: number; loads: Load[]; body: number; text: string }

/** Reads the packages in a file up to \begin{document}. Loads inside braces or conditions are not `plain`. */
function read(source: string): Preamble {
  const text = withoutComments(source)
  const p: Preamble = { documentClass: '', classEnd: -1, loads: [], body: -1, text }
  let depth = 0
  const conditions: string[] = []
  const pattern = /\\newif\s*\\if[a-zA-Z@]+|\\(if[a-zA-Z@]*|fi|else|begin\s*\{document\}|usepackage|RequirePackage|documentclass|LoadClass)(?![a-zA-Z@])|\\[\s\S]|[{}]/g
  for (let m; (m = pattern.exec(text)); ) {
    if (m[0] === '{') depth++
    else if (m[0] === '}') depth--
    const command = m[1]
    if (!command) continue
    if (/^begin/.test(command)) { if (depth === 0 && !conditions.length) { p.body = m.index; break } }
    else if (command === 'fi') conditions.pop()
    // These take their branches in braces and have no \fi.
    else if (/^if(thenelse|toggle|bool|(cs)?(un)?def|(cs)?def(string|empty|void|macro|counter|length)|str.*|package.*|class.*|file.*|numcomp|dimcomp|blank|Boolean.*|NoValue.*|Value.*)$/i.test(command)) continue
    else if (/^if/.test(command)) conditions.push(command)
    else if (command !== 'else' && !conditions.includes('iffalse')) {
      const options = group(text, pattern.lastIndex, '[', ']')
      const names = group(text, options?.end ?? pattern.lastIndex, '{', '}')
      if (!names) continue
      pattern.lastIndex = names.end
      const plain = depth === 0 && !conditions.length
      if (/lass$/.test(command)) { p.documentClass = names.text.trim(); if (plain) p.classEnd = names.end }
      else p.loads.push({ names: names.text.split(',').map(n => n.trim()).filter(Boolean), start: m.index, end: names.end, plain })
    }
  }
  return p
}

export interface Loaded {
  documentClass: string
  /** Where each package is loaded, or null when another package or the class brings it. */
  packages: Map<string, { path: string; line: number } | null>
  /** The preamble of the main file and the files it reads, without comments. */
  text: string
}

/** Finds the packages of a project: in the main file, and in the files and styles of the project that it reads before \begin{document}. */
export function loadedPackages(sources: ReadonlyMap<string, string>, main: string): Loaded {
  const loaded: Loaded = { documentClass: '', packages: new Map(), text: '' }
  const has = (p: string) => sources.has(p)
  const bring = (names: string[] = []) => { for (const n of names) if (!loaded.packages.has(n)) loaded.packages.set(n, null) }
  const seen = new Set<string>()
  const visit = (path: string) => {
    if (seen.has(path)) return
    seen.add(path)
    const source = sources.get(path)!
    const { documentClass, loads, body, text } = read(source)
    const preamble = body < 0 ? text : text.slice(0, body)
    loaded.text += preamble + '\n'
    if (documentClass) {
      loaded.documentClass ||= documentClass
      bring(classBrings[documentClass])
      if (has(`${documentClass}.cls`)) visit(`${documentClass}.cls`)
    }
    for (const { names, start } of loads) for (const name of names) {
      if (!loaded.packages.get(name)) loaded.packages.set(name, { path, line: source.slice(0, start).split('\n').length })
      bring(brings[name])
      if (has(`${name}.sty`)) visit(`${name}.sty`)
    }
    for (const m of preamble.matchAll(/\\input\s*\{([^}]+)\}/g)) {
      const file = resolveInput(m[1], has)
      if (file) visit(file)
    }
  }
  if (has(main)) visit(main)
  return loaded
}

/** What a line of the preamble defines, so that nothing is defined twice. */
const defines = (line: string) => /^\\(?:new|renew|provide|Declare|New)[a-zA-Z]*\*?\s*\{?\s*\\?([a-zA-Z@]+)/.exec(line)?.[1]
const squeeze = (text: string) => text.replace(/\s+/g, '')

function hasLine(line: string, text: string): boolean {
  const library = /^\\(usetikzlibrary|usepgfplotslibrary)\{(.+)\}$/.exec(line)
  if (library) return library[2].split(',').every(name => new RegExp(`\\\\${library[1]}\\s*\\{[^}]*\\b${name.trim().replace('.', '\\.')}\\b`).test(text))
  if (/^\\pgfplotsset\{compat/.test(line)) return /\\pgfplotsset\s*\{[^}]*compat/.test(text)
  const name = defines(line)
  if (name) return new RegExp(`\\\\(?:new|provide|Declare|New)[a-zA-Z]*\\*?\\s*\\{?\\s*\\\\?${name}(?![a-zA-Z@])`).test(text)
  return squeeze(text).includes(squeeze(line))
}

export interface Plan {
  /** Packages to add, in order. */
  packages: string[]
  /** Lines that load them. */
  loads: string[]
  /** Other lines for the preamble. */
  lines: string
  /** A package the page wants, and one in the project that it does not work with. */
  clash?: [string, string]
  /** Packages that the example itself loads and the project has already. */
  already: string[]
}

/** Works out what a page of the guide needs that the project does not have yet. */
export function planFor(entry: Entry, project: Loaded): Plan {
  const have = project.packages
  const packages = (entry.needs ?? []).filter(n => !have.has(n))
  const loads = packages.map(loadLine)
  const already: string[] = []
  let lines = entry.preamble && entry.preamble.split('\n').filter(l => !hasLine(l, project.text)).join('\n')
  if (entry.place === 'preamble' && entry.code) {
    const { loads: own } = read(entry.code)
    for (const { names, start, end } of own) {
      if (names.every(n => have.has(n))) already.push(...names)
      else { packages.push(...names.filter(n => !packages.includes(n))); loads.push(entry.code.slice(start, end)) }
    }
    const rest = own.reduceRight((text, l) => text.slice(0, l.start) + text.slice(l.end), entry.code).replace(/^\s*\n/gm, '').trim()
    // One-line definitions are checked one by one, longer settings as a whole.
    const single = rest.split('\n').every(l => l.startsWith('\\') && balanced(l))
    lines = [lines, ...(single ? rest.split('\n') : [rest]).filter(l => l && !hasLine(l, project.text))].filter(Boolean).join('\n')
  }
  const clash = clashes.flatMap(([a, b]): [string, string][] => [[a, b], [b, a]]).find(([mine, theirs]) => packages.includes(mine) && have.has(theirs))
  return { packages, loads, lines: lines ?? '', clash, already }
}

/** Adds packages where their order is right, and other lines before \begin{document}. Null when the file has no clear place for them. */
export function addToPreamble(source: string, loads: string[], lines = ''): string | null {
  let text = source
  for (const line of loads) {
    const { classEnd, body, loads: present, text: bare } = read(text)
    if (classEnd < 0 || body < 0) return null
    const names = read(line).loads[0]?.names ?? []
    const mine = Math.max(...names.map(rank))
    const plain = present.filter(l => l.plain)
    const needed = names.map(n => plain.findLastIndex(l => l.names.includes(follows[n]))).reduce((a, b) => Math.max(a, b), -1)
    const before = plain.find((l, i) => i > needed && l.names.some(n => rank(n) > mine))
    if (before) {
      const lineStart = text.lastIndexOf('\n', before.start - 1) + 1
      const at = bare.slice(lineStart, before.start).trim() ? before.start : lineStart
      text = `${text.slice(0, at)}${line}\n${text.slice(at)}`
    } else {
      const end = Math.max(classEnd, plain.at(-1)?.end ?? 0)
      const lineEnd = text.indexOf('\n', end)
      // A comment after the last package stays on its line, but nothing else may be cut off from it.
      const at = lineEnd > 0 && !bare.slice(end, lineEnd).trim() ? lineEnd : end
      text = `${text.slice(0, at)}\n${line}${text[at] === '\n' ? '' : '\n'}${text.slice(at)}`
    }
  }
  if (lines) {
    const { classEnd, body } = read(text)
    if (classEnd < 0 || body < 0) return null
    const gap = /(^|\n)[ \t]*\n[ \t]*$/.test(text.slice(0, body)) ? '' : '\n'
    text = `${text.slice(0, body)}${gap}${lines}\n\n${text.slice(body)}`
  }
  return text
}

const mathsEnvironment = /^(math|displaymath|equation|align|alignat|flalign|gather|multline|eqnarray)\*?$/

/** Whether a position is inside a formula. Formulas hold no empty lines, so only the paragraph matters. */
export function inMaths(source: string, at: number): boolean {
  const text = withoutComments(source.slice(0, at)).split(/\n[ \t]*\n/).at(-1)!
  let open = ''
  for (const m of text.matchAll(/\\(begin|end)\s*\{([^}]*)\}|\\[\s\S]|\$\$?/g)) {
    if (m[1]) { if (mathsEnvironment.test(m[2])) open = m[1] === 'begin' ? m[2] : '' }
    else if (m[0] === '\\(' || m[0] === '\\[') open = m[0]
    else if (m[0] === '\\)' || m[0] === '\\]') open = ''
    // $$ inside $...$ is the end of one formula and the start of the next.
    else if (m[0][0] === '$') open = open ? (open === '$' && m[0] === '$$' ? '$' : '') : m[0]
  }
  return !!open
}

/** Says why an example cannot go at a position, or returns nothing when it can. */
export function whyNot(entry: Entry, path: string, source: string, at: number): string | undefined {
  if (entry.place === '.bib file') return /\.bib$/i.test(path) ? undefined : 'Open a .bib file first. This example belongs there.'
  if (!/\.(tex|ltx|tikz|sty|cls)$/i.test(path)) return 'Open a .tex file first.'
  const { body, text } = read(source)
  const end = text.indexOf('\\end{document}')
  let depth = 0
  for (const m of text.slice(0, at).matchAll(/\\[\s\S]|[{}]/g)) depth += m[0] === '{' ? 1 : m[0] === '}' ? -1 : 0
  if (body >= 0 && at < body + '\\begin{document}'.length && depth <= 0) return 'The cursor is above \\begin{document}. Click in the text where the example should go.'
  if (body >= 0 && end >= 0 && at > end) return 'The cursor is below \\end{document}. Click in the text where the example should go.'
}

/** The example as it should be typed at a position: in maths signs if need be, and on lines of its own if it is long. */
export function fitExample(entry: Entry, source: string, at: number): string {
  let code = entry.code ?? ''
  const block = code.includes('\n') || /^\\(begin|\[|section|chapter|part)/.test(code)
  if (entry.maths && !inMaths(source, at)) code = block ? `\\[\n  ${code.replace(/\n/g, '\n  ')}\n\\]` : `$${code}$`
  if (!block || (entry.maths && inMaths(source, at))) return code
  const before = source.slice(source.lastIndexOf('\n', at - 1) + 1, at)
  const newline = source.indexOf('\n', at)
  const after = source.slice(at, newline < 0 ? undefined : newline)
  const indent = /^\s*/.exec(before)![0]
  return `${before.trim() ? `\n${indent}` : ''}${code.replace(/\n(?=.)/g, `\n${indent}`)}${after.trim() ? `\n${indent}` : ''}`
}
