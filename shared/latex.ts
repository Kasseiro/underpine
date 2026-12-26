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
}

/** Blanks out comments but keeps every character position. */
export const withoutComments = (text: string) =>
  text.replace(/(^|[^\\])((?:\\\\)*)(%[^\n]*)/g, (_, a, b, c) => a + b + ' '.repeat(c.length))

function lineCounter(text: string) {
  let at = 0
  let line = 1
  return (offset: number) => {
    for (; at < offset; at++) if (text.charCodeAt(at) === 10) line++
    return line
  }
}

const citePattern = /\\([a-zA-Z]*cite[a-zA-Z]*)\*?\s*((?:\[[^\]]*\]\s*){0,2})\{([^}]*)\}/g
/** Commands that contain "cite" but do not take citation keys. */
const notCitations = /^(citestyle|setcitestyle|citecolor|DeclareCite.*|citereset|citeindex.*)$/

export function indexSources(sources: Iterable<[string, string]>): ProjectIndex {
  const index: ProjectIndex = { labels: [], citations: [], bibitems: new Set(), citesAll: false }
  for (const [path, raw] of sources) {
    if (!/\.(tex|ltx|tikz)$/i.test(path)) continue
    const text = withoutComments(raw)
    let lineAt = lineCounter(text)
    for (const m of text.matchAll(/\\label\s*\{([^}]+)\}/g)) index.labels.push({ name: m[1].trim(), path, line: lineAt(m.index) })
    lineAt = lineCounter(text)
    for (const m of text.matchAll(citePattern)) {
      if (notCitations.test(m[1])) continue
      const line = lineAt(m.index)
      for (const key of m[3].split(',').map(k => k.trim()).filter(Boolean)) {
        if (key === '*') index.citesAll = true
        else if (!/[#\\]/.test(key)) index.citations.push({ name: key, path, line })
      }
    }
    for (const m of text.matchAll(/\\bibitem\s*(?:\[[^\]]*\])?\s*\{([^}]+)\}/g)) index.bibitems.add(m[1].trim())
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
    const pattern = /\\(?:(part|chapter|section|subsection|subsubsection|frametitle)\*?\s*(?:\[[^\]]*\]\s*)?(?=\{)|(input|include|subfile)\s*\{([^}]+)\}|begin\s*\{frame\}\s*(?:<[^>]*>)?\s*(?:\[[^\]]*\]\s*)?(?=\{))/g
    for (const m of text.matchAll(pattern)) {
      if (m[2]) {
        const target = resolveInput(m[3], p => sources.has(p))
        if (target) visit(target)
        continue
      }
      const title = readBraces(text, m.index + m[0].length)
        .replace(/\\label\s*\{[^}]*\}/g, '').replace(/\\[a-zA-Z]+\s*/g, '').replace(/[{}]/g, '').replace(/~/g, ' ').replace(/\s+/g, ' ').trim()
      if (title) found.push({ level: m[1] ? levels[m[1]] : 3, title, path, line: lineAt(m.index) })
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
    .replace(/\\begin\{(equation|align|gather|multline|verbatim|lstlisting|tikzpicture|tabular)(\*?)\}[\s\S]*?\\end\{\1\2\}/g, ' ')
    .replace(/\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\$(?:\\.|[^$\\])*\$/g, ' x ')
    .replace(/\\(begin|end|label|ref|eqref|autoref|cref|Cref|[a-zA-Z]*cite[a-zA-Z]*|input|include|includegraphics|bibliography|bibliographystyle|addbibresource|usepackage|documentclass|vspace|hspace)\*?\s*(\[[^\]]*\]\s*)*\{[^}]*\}/g, ' ')
    .replace(/\\[a-zA-Z]+\*?(\[[^\]]*\])?/g, ' ')
  return text.match(/[\p{L}\p{N}][\p{L}\p{N}'’\-]*/gu)?.length ?? 0
}
