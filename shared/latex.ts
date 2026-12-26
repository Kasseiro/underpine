export interface Place { path: string; line: number }
export interface Named extends Place { name: string }
export interface Heading extends Place { level: number; title: string }

export interface ProjectIndex {
  labels: Named[]
  citations: Named[]
  /** Keys defined with \bibitem instead of a .bib file. */
  bibitems: Set<string>
  /** True when \nocite{*} puts every reference in the document. */
  citesAll: boolean
  /** .bib files the document loads, as written. */
  bibFiles: string[]
}

/** Blanks out comments and verbatim text but keeps every character position. */
export function withoutComments(text: string): string {
  const blank = (s: string) => s.replace(/[^\n]/g, ' ')
  return text.replace(/\\verb\*?([^\sa-zA-Z*])[^\n]*?\1|\\begin\{(verbatim\*?|comment|lstlisting|minted)\}[\s\S]*?\\end\{\2\}|\\[\s\S]|%[^\n]*/g,
    m => (/^(%|\\verb\W|\\begin)/.test(m) ? blank(m) : m))
}

function lineCounter(text: string) {
  let at = 0
  let line = 1
  return (offset: number) => {
    for (; at < offset; at++) if (text.charCodeAt(at) === 10) line++
    return line
  }
}

/** Reads one bracketed group at `i`, minding braces inside it. Returns its text and what follows. */
export function group(text: string, i: number, open: string, close: string): { text: string; end: number } | null {
  while (/\s/.test(text[i] ?? '')) i++
  if (text[i] !== open) return null
  let depth = 0
  const limit = Math.min(text.length, i + 5000)
  for (let at = i + 1; at < limit; at++) {
    const c = text[at]
    if (c === '\\') at++
    else if (c === close && depth === 0) return { text: text.slice(i + 1, at), end: at + 1 }
    else if (c === '{') depth++
    else if (c === '}') depth--
  }
  return null
}

const citePattern = /\\([a-zA-Z]*[cC]ite[a-zA-Z]*)\*?/g
/** Commands that contain "cite" but do not take citation keys. */
const notCitations = /^(citestyle|setcitestyle|citecolor|DeclareCite.*|citereset|citeindex.*|defcitealias|AtEveryCite.*|AtNextCite.*|renewcite.*|newcite.*)$/

/** The key lists given to one citation command. Commands such as \parencites take several. */
function citedKeys(text: string, i: number, many: boolean): string[] {
  const lists: string[] = []
  if (many) for (let g; (g = group(text, i, '(', ')')); ) i = g.end
  do {
    for (let n = 0, g; n < 2 && (g = group(text, i, '[', ']')); n++) i = g.end
    const keys = group(text, i, '{', '}')
    if (!keys) break
    lists.push(keys.text)
    i = keys.end
  } while (many)
  return lists.flatMap(l => l.split(',')).map(k => k.trim()).filter(Boolean)
}

export function indexSources(sources: Iterable<[string, string]>): ProjectIndex {
  const index: ProjectIndex = { labels: [], citations: [], bibitems: new Set(), citesAll: false, bibFiles: [] }
  for (const [path, raw] of sources) {
    if (!/\.(tex|ltx|tikz)$/i.test(path)) continue
    const text = withoutComments(raw)
    let lineAt = lineCounter(text)
    for (const m of text.matchAll(/\\label\s*\{([^}]+)\}/g)) index.labels.push({ name: m[1].trim(), path, line: lineAt(m.index) })
    lineAt = lineCounter(text)
    for (const m of text.matchAll(citePattern)) {
      if (notCitations.test(m[1])) continue
      const line = lineAt(m.index)
      for (const key of citedKeys(text, m.index + m[0].length, /cites$/.test(m[1]))) {
        if (key === '*') index.citesAll ||= m[1] === 'nocite'
        else if (!/[#\\{}]/.test(key)) index.citations.push({ name: key, path, line })
      }
    }
    for (const m of text.matchAll(/\\bibitem\s*(?:\[[^\]]*\])?\s*\{([^}]+)\}/g)) index.bibitems.add(m[1].trim())
    for (const m of text.matchAll(/\\(?:addbibresource|bibliography)\s*(?:\[[^\]]*\])?\s*\{([^}]+)\}/g)) index.bibFiles.push(...m[1].split(',').map(f => f.trim().replace(/^\.\//, '').replace(/(\.bib)?$/i, '.bib')))
  }
  return index
}

const levels: Record<string, number> = { part: 0, chapter: 1, section: 2, subsection: 3, subsubsection: 4, frametitle: 3 }

function readBraces(text: string, open: number): string {
  let depth = 0
  for (let i = open; i < text.length; i++) {
    if (text[i] === '\\') i++
    else if (text[i] === '{') depth++
    else if (text[i] === '}' && --depth === 0) return text.slice(open + 1, i)
  }
  return ''
}

/** The \include names in the main file, in order. */
export const includes = (main: string) => [...withoutComments(main).matchAll(/\\include\s*\{([^}]+)\}/g)].map(m => m[1].trim())

export function resolveInput(name: string, has: (path: string) => boolean): string | undefined {
  const clean = name.trim().replace(/^\.\//, '')
  return [clean, `${clean}.tex`].find(has)
}

/** Headings in reading order, following \input and \include from the main file. */
export function outline(sources: Map<string, string>, main: string): Heading[] {
  const found: Heading[] = []
  const visiting = new Set<string>()
  const visit = (path: string) => {
    const raw = sources.get(path)
    if (raw === undefined || visiting.has(path)) return
    visiting.add(path)
    const text = withoutComments(raw)
    const lineAt = lineCounter(text)
    const pattern = /\\(?:(part|chapter|section|subsection|subsubsection|frametitle)\*?\s*(?:\[(?:[^[\]]|\[[^\]]*\])*\]\s*)?(?=\{)|(input|include|subfile)\s*\{([^}]+)\}|begin\s*\{frame\}\s*(?:<[^>]*>)?\s*(?:\[[^\]]*\]\s*)?(?=\{))/g
    for (const m of text.matchAll(pattern)) {
      if (m[2]) {
        const target = resolveInput(m[3], p => sources.has(p))
        if (target) visit(target)
        continue
      }
      const title = readBraces(text, m.index + m[0].length)
        .replace(/\\label\s*\{[^}]*\}/g, '').replace(/\$([^$]*)\$/g, (_, maths) => maths.replace(/\\/g, '')).replace(/\\[a-zA-Z]+\s*/g, '').replace(/[{}]/g, '').replace(/~/g, ' ').replace(/\s+/g, ' ').trim()
      if (title && !/#\d/.test(title)) found.push({ level: m[1] ? levels[m[1]] : 3, title, path, line: lineAt(m.index) })
    }
    visiting.delete(path)
  }
  visit(main)
  return found
}

/** An estimate of the words a reader sees: commands, maths and comments are left out. */
export function countWords(raw: string): number {
  let text = withoutComments(raw)
  const begin = text.indexOf('\\begin{document}')
  if (begin >= 0) text = text.slice(begin + 16)
  text = text
    // Line breaks such as \\[4pt], and \$, would otherwise look like the start of maths.
    .replace(/\\\\\*?(\[[^\]]*\])?|\\\$/g, ' ')
    .replace(/\\begin\{(equation|align|gather|multline|verbatim|lstlisting|tikzpicture|tabular)(\*?)\}[\s\S]*?\\end\{\1\2\}/g, ' ')
    .replace(/\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\$(?:\\.|[^$\\])*\$/g, ' x ')
    .replace(/\\(begin|end|label|ref|eqref|autoref|cref|Cref|[a-zA-Z]*cite[a-zA-Z]*|input|include|includegraphics|bibliography|bibliographystyle|addbibresource|usepackage|documentclass|vspace|hspace)\*?\s*(\[[^\]]*\]\s*)*\{[^}]*\}/g, ' ')
    .replace(/\\[a-zA-Z]+\*?(\[[^\]]*\])?/g, ' ')
  return text.match(/[\p{L}\p{N}][\p{L}\p{N}'’\-]*/gu)?.length ?? 0
}

/** The \include of the main file that brings in `path`, directly or through other files. */
export function chapterOf(sources: Map<string, string>, main: string, path: string): string | null {
  if (path === main) return null
  const has = (p: string) => sources.has(p)
  const reaches = (from: string, seen: Set<string>): boolean => {
    if (from === path) return true
    if (seen.has(from)) return false
    seen.add(from)
    for (const m of withoutComments(sources.get(from) ?? '').matchAll(/\\(?:input|include|subfile)\s*\{([^}]+)\}/g)) {
      const next = resolveInput(m[1], has)
      if (next && reaches(next, seen)) return true
    }
    return false
  }
  return includes(sources.get(main) ?? '').find(name => { const file = resolveInput(name, has); return file && reaches(file, new Set([main])) }) ?? null
}
