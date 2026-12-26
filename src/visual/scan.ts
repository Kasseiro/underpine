import { plain } from '../../shared/bibtex.ts'

/**
 * A small, tolerant reader of LaTeX for the visual editor. It never fails: whatever it does not
 * understand becomes a `source` node, which the editor shows as written.
 *
 * The document is read in chunks of about a paragraph. Positions inside a chunk count from its
 * start, so an edit only means reading the chunks it touches again.
 */
export interface Node {
  kind: 'span' | 'char' | 'join' | 'indent' | 'break' | 'math' | 'cite' | 'ref' | 'label' | 'link' | 'image' | 'input' | 'note' | 'code'
    | 'item' | 'begin' | 'end' | 'table' | 'verbatim' | 'comment' | 'setup' | 'source'
  from: number
  to: number
  /** The command or environment, or the kind of styling of a span. */
  name: string
  /** What the reader sees or needs: a character, the maths, a key, a path. */
  text: string
  /** Where the editable content of a span begins and ends. */
  start: number
  end: number
  children: Node[]
  /** The whole lines this takes up, when nothing else is on them. */
  lines?: [number, number]
  /** Optional arguments. */
  options: string[]
  /** Number of an item, or level of a heading. */
  n: number
  display: boolean
}
export interface Frame { name: string; items: number }
export interface Chunk {
  length: number
  before: Frame[]
  after: Frame[]
  nodes: Node[]
  /** Open environments from each position on. */
  frames: [number, Frame[]][]
  /** Starts of the lines as they are shown, leaving out those joined to the line before. */
  lines: { at: number; blank: boolean }[]
  /** Something here is still open, so text further on can change how this chunk reads. */
  loose: boolean
}
export interface Scan { chunks: Chunk[]; starts: number[] }

const set = (words: string) => new Set(words.split(/\s+/))
export const lists = set('itemize enumerate description')
const centred = set('center figure figure* table table* wrapfigure wraptable subfigure subtable')
const quotes = set('quote quotation abstract verse')
export const statements = set('theorem lemma proposition corollary definition remark example proof claim conjecture assumption note')
const wrappers = set('minipage columns column multicols landscape flushleft flushright spacing singlespace onehalfspace doublespace titlepage subequations frame block alertblock exampleblock')
const mathNames = set('equation align gather multline alignat flalign eqnarray displaymath math dmath')
const tables = set('tabular tabular* tabularx tabulary longtable')
const raw = set('verbatim verbatim* Verbatim lstlisting minted comment filecontents filecontents*')
const drawings = set('tikzpicture algorithmic algorithm2e axis forest pgfpicture thebibliography')
const isMath = (name: string) => mathNames.has(name.replace(/\*$/, ''))
export const isKnown = (name: string) => lists.has(name) || centred.has(name) || quotes.has(name) || statements.has(name) || wrappers.has(name)

const spans: Record<string, string> = {
  textbf: 'bold', textit: 'italic', emph: 'italic', textsl: 'italic', texttt: 'mono', textsc: 'caps', underline: 'underline', uline: 'underline',
  enquote: 'quote', footnote: 'footnote', footnotetext: 'footnote', thanks: 'footnote', textsuperscript: 'sup', textsubscript: 'sub',
  textrm: 'plain', textnormal: 'plain', textup: 'plain', mbox: 'plain', text: 'plain',
  caption: 'caption', title: 'title', subtitle: 'subtitle', author: 'author', institute: 'author', date: 'date',
}
export const headings = ['part', 'chapter', 'section', 'subsection', 'subsubsection', 'paragraph', 'subparagraph']
const otherHeadings: Record<string, number> = { frametitle: 3, framesubtitle: 4 }
/** Whether what stands in the braces of a command is running text, as far as this reader knows. */
export const takesText = (name: string) => Object.hasOwn(spans, name) || headings.includes(name) || Object.hasOwn(otherHeadings, name)
/** Whether characters such as & and _ have a meaning of their own in an environment. */
export const isCode = (name: string) => isMath(name) || tables.has(name) || raw.has(name) || drawings.has(name)
const notes = set('maketitle titlepage tableofcontents listoffigures listoftables printbibliography bibliography newpage clearpage cleardoublepage pagebreak appendix centering')
const references = set('ref eqref autoref cref Cref pageref nameref vref Vref autopageref')
const notCitations = /^(nocite|citestyle|setcitestyle|citecolor|DeclareCite.*|citereset|defcitealias|AtEveryCite.*|AtNextCite.*|renewcite.*|newcite.*)$/
const symbols: Record<string, string> = {
  ldots: '…', dots: '…', textellipsis: '…', textbackslash: '\\', textasciitilde: '~', textasciicircum: '^', textendash: '–', textemdash: '—', textbar: '|',
  textless: '<', textgreater: '>', LaTeX: 'LaTeX', TeX: 'TeX', LaTeXe: 'LaTeX2e', BibTeX: 'BibTeX', S: '§', P: '¶', dag: '†', ddag: '‡', copyright: '©', textregistered: '®', texttrademark: '™',
  pounds: '£', euro: '€', texteuro: '€', textdegree: '°', quad: '\u2003', qquad: '\u2003\u2003', and: ', ', slash: '/', textquotesingle: "'", textquotedblleft: '“', textquotedblright: '”',
  ss: 'ß', ae: 'æ', AE: 'Æ', oe: 'œ', OE: 'Œ', aa: 'å', AA: 'Å', o: 'ø', O: 'Ø', l: 'ł', L: 'Ł', i: 'ı',
}
const escaped: Record<string, string> = { '%': '%', '&': '&', $: '$', '#': '#', _: '_', '{': '{', '}': '}', ' ': ' ', ',': '\u2009', ';': '\u2005', ':': '\u2005' }

/** What starts a line of its own, so the line before it is not joined to it. */
const ownLine = /[ \t]*(?:%|\$\$|\\\[|\\(?:begin|end|item|part|chapter|section|subsection|subsubsection|paragraph|subparagraph|frametitle|framesubtitle|input|include|subfile|caption|label|centering|maketitle|tableofcontents|listof[a-z]+|printbibliography|bibliography|bibliographystyle|newpage|clearpage|cleardoublepage|appendix|title|author|date)(?![a-zA-Z]))/y
const labelLine = /[ \t]*\\label\{[^{}\n]*\}[ \t]*(?=\n|$)/y
const test = (pattern: RegExp, text: string, at: number) => { pattern.lastIndex = at; return pattern.exec(text) }

/** Pairs up `\begin{name}` and `\end{name}`, going over the text only once however often it is asked. */
class Pairs {
  private at = 0
  private open: number[] = []
  private ends = new Map<number, number>()
  private text: string
  private pattern: RegExp
  constructor(text: string, name: string) {
    this.text = text
    this.pattern = new RegExp(`%[^\\n]*|\\\\(?:(begin|end)\\s*\\{${name.replace('*', '\\*')}\\}|[\\s\\S])`, 'g')
  }
  end(begin: number): number | undefined {
    if (begin >= this.at) { this.at = begin; this.open = [] }
    while (!this.ends.has(begin)) {
      this.pattern.lastIndex = this.at
      const m = this.pattern.exec(this.text)
      if (!m) { this.at = this.text.length; break }
      this.at = this.pattern.lastIndex
      if (m[1] === 'begin') this.open.push(m.index)
      else if (m[1] && this.open.length) this.ends.set(this.open.pop()!, this.at)
    }
    return this.ends.get(begin)
  }
}
type PairsOf = Map<string, Pairs>

/** Finds where the chunk at `from` ends, and the partner of every brace and closed environment in it. */
function extent(text: string, from: number, pairs: PairsOf, wholeText = false) {
  const closed = new Map<number, number>()
  const open: number[] = []
  let loose = false
  let i = from
  for (let m; !wholeText && (m = test(/[ \t]*\n/y, text, i)); ) i += m[0].length
  for (; i < text.length; i++) {
    const c = text[i]
    if (c === '\\') {
      const next = text[i + 1]
      if (next === 'b') {
        const name = test(/\\begin\s*\{([a-zA-Z]+\d?\*?)\}/y, text, i)?.[1]
        if (name && raw.has(name)) {
          const end = text.indexOf(`\\end{${name}}`, i)
          if (end < 0) loose = true
          const to = end < 0 ? text.length : end + name.length + 6
          closed.set(i - from, to - from)
          i = to - 1
          continue
        }
        if (name && (tables.has(name) || drawings.has(name))) {
          if (!pairs.has(name)) pairs.set(name, new Pairs(text, name))
          const end = pairs.get(name)!.end(i)
          if (end) { closed.set(i - from, end - from); i = end - 1; continue }
          loose = true
        }
      } else if (next === 'v' || next === 'l') {
        const m = test(/\\(?:verb\*?|lstinline(?:\[[^\]\n]{0,300}\])?)([^\sa-zA-Z*{[])/y, text, i)
        if (m) {
          const at = i + m[0].length
          const end = text.indexOf(m[1], at)
          if (end >= 0 && !text.slice(at, end).includes('\n')) { closed.set(i - from, end + 1 - from); i = end; continue }
        }
      } else if (next === 'u' || next === 'h' || next === 'n') {
        // Addresses may hold % and # as they are.
        const m = test(/\\(?:url|href|nolinkurl)\s*\{/y, text, i)
        if (m) {
          const at = i + m[0].length
          const end = test(/(?:[^{}\n\\]|\\.)*\}/y, text, at)
          if (end) { closed.set(at - 1 - from, at + end[0].length - 1 - from); i = at + end[0].length - 1; continue }
        }
      }
      i++
    } else if (c === '%') {
      const line = text.indexOf('\n', i)
      i = line < 0 ? text.length : line - 1
    } else if (c === '{') open.push(i)
    else if (c === '}') { const partner = open.pop(); if (partner !== undefined) closed.set(partner - from, i - from) }
    else if (c === '\n' && !wholeText) {
      const m = test(/\n(?:[ \t]*\n)+/y, text, i)
      if (m) return { end: i + m[0].length, closed, loose }
    }
  }
  return { end: text.length, closed, loose }
}

const deepest = 40
const mostFrames = 100

class Reader {
  nodes: Node[] = []
  frames: Frame[]
  snapshots: [number, Frame[]][]
  private s: string
  private closed: Map<number, number>
  /** Closing marks known not to follow any more. */
  private missing = new Set<string>()
  /** Whether the line so far holds running text, and whether something ended it. */
  private hasText = false
  private ended = false

  constructor(s: string, closed: Map<number, number>, frames: Frame[]) {
    this.s = s
    this.closed = closed
    this.frames = frames
    this.snapshots = [[0, frames]]
  }

  private add(kind: Node['kind'], from: number, to: number, more: Partial<Node> = {}): number {
    this.nodes.push({ kind, from, to, name: '', text: '', start: from, end: to, children: [], options: [], n: 0, display: false, ...more })
    return to
  }
  /** Adds something that may fill whole lines, taking over the indentation before it. */
  private block(kind: Node['kind'], from: number, to: number, more: Partial<Node> = {}): number {
    let line = from
    while (line > 0 && /[ \t]/.test(this.s[line - 1])) line--
    const rest = test(/[ \t]*(?=\n|$)/y, this.s, to)
    if (rest && (line === 0 || this.s[line - 1] === '\n')) {
      const last = this.nodes.at(-1)
      if (last?.kind === 'indent' && last.to === from) this.nodes.pop()
      more = { ...more, lines: [line, to + rest[0].length] }
    }
    this.add(kind, from, to, more)
    this.ended = true
    return to
  }
  private inline(kind: Node['kind'], from: number, to: number, more: Partial<Node> = {}): number {
    this.hasText = true
    return this.add(kind, from, to, more)
  }
  private setFrames(at: number, frames: Frame[]) { this.frames = frames; this.snapshots.push([at, frames]) }

  read(i: number, limit: number, depth: number) {
    if (depth === 0) i = this.indent(i)
    while (i < limit) {
      const run = test(/[^\\\n%$~\-`']+/y, this.s, i)
      if (run) {
        if (run[0].trim()) this.hasText = true
        i += run[0].length
        continue
      }
      const next = this.step(i, limit, depth)
      i = Math.max(i + 1, next)
    }
  }

  private indent(at: number): number {
    const m = test(/[ \t]+(?=[^\s])/y, this.s, at)
    return m ? this.add('indent', at, at + m[0].length) : at
  }

  private step(i: number, limit: number, depth: number): number {
    const { s } = this
    switch (s[i]) {
      case '\\': return this.command(i, limit, depth)
      case '\n': return this.newline(i, limit, depth)
      case '%': {
        const line = s.indexOf('\n', i)
        this.add('comment', i, line < 0 || line > limit ? limit : line)
        this.ended = true
        return this.nodes.at(-1)!.to
      }
      case '$': {
        const mark = s[i + 1] === '$' ? '$$' : '$'
        const end = this.dollar(i + mark.length, limit, mark)
        if (end < 0 || end === i + mark.length) return i + mark.length
        return this.maths(i, i + mark.length, end, end + mark.length, mark === '$$')
      }
      case '~': return this.inline('char', i, i + 1, { text: '\u00a0' })
      case '-': {
        const n = test(/-+/y, s, i)![0].length
        return n === 2 || n === 3 ? this.inline('char', i, i + n, { text: n === 2 ? '–' : '—' }) : i + n
      }
      case '`': return s[i + 1] === '`' ? this.inline('char', i, i + 2, { text: '“' }) : this.inline('char', i, i + 1, { text: '‘' })
      case "'": return s[i + 1] === "'" ? this.inline('char', i, i + 2, { text: '”' }) : i + 1
    }
    return i + 1
  }

  private newline(i: number, limit: number, depth: number): number {
    const { s } = this
    const next = i + test(/\n[ \t]*/y, s, i)![0].length
    if (next >= limit || s[next] === '\n') {
      this.hasText = this.ended = false
      return i + 1
    }
    const last = this.nodes.at(-1)
    // A label under its heading or caption is shown beside it.
    const label = last?.kind === 'span' && (last.n > 0 || last.name === 'caption' || last.name === 'frame') && last.to <= i && !!test(labelLine, s, i + 1)
    if (label || (!this.ended && (depth > 0 || (this.hasText && !test(ownLine, s, i + 1))))) return this.add('join', i, next)
    this.hasText = this.ended = false
    return depth > 0 ? next : this.indent(i + 1)
  }

  /** The `$` that ends maths starting at `i`, or -1. */
  private dollar(i: number, limit: number, mark: string): number {
    const { s } = this
    for (; i < limit; i++) {
      const c = s[i]
      if (c === '\\') i++
      else if (c === '%') { i = s.indexOf('\n', i); if (i < 0) return -1 }
      else if (c === '{') { const end = this.closed.get(i); if (end === undefined) return -1; i = end }
      else if (c === '}') return -1
      else if (c === '$') return s.startsWith(mark, i) ? i : -1
    }
    return -1
  }
  private closing(i: number, limit: number, mark: string): number {
    if (this.missing.has(mark + limit)) return -1
    const { s } = this
    const pattern = /%[^\n]*|\\[\s\S]/g
    pattern.lastIndex = i
    for (let m; (m = pattern.exec(s)) && m.index < limit; ) if (m[0][0] === '\\' && s.startsWith(mark, m.index)) return m.index
    this.missing.add(mark + limit)
    return -1
  }
  private maths(from: number, start: number, end: number, to: number, display: boolean, name = ''): number {
    const node = { text: this.s.slice(start, end), start, end, display, name }
    if (display) return this.block('math', from, to, node)
    return this.inline('math', from, to, node)
  }

  private bracket(i: number, limit: number): number {
    if (this.s[i] !== '[') return -1
    for (let at = i + 1, stop = Math.min(limit, i + 2000); at < stop; at++) {
      const c = this.s[at]
      if (c === '\\') at++
      else if (c === '{') at = this.closed.get(at) ?? stop
      else if (c === ']') return at
      else if (c === '}') return -1
    }
    return -1
  }
  private brace(i: number, limit: number): number {
    const end = this.s[i] === '{' ? this.closed.get(i) : undefined
    return end !== undefined && end < limit ? end : -1
  }
  private spaces = (i: number) => i + test(/[ \t]*(?:\n(?![ \t]*\n)[ \t]*)?/y, this.s, i)![0].length

  /** Reads `[..]` groups and then `count` groups in braces. */
  private args(i: number, limit: number, count: number): { options: string[]; args: [number, number][]; to: number } | null {
    const options: string[] = []
    const args: [number, number][] = []
    for (let at; (at = this.bracket(this.spaces(i), limit)) >= 0; i = at + 1) options.push(this.s.slice(this.spaces(i) + 1, at))
    for (; args.length < count; i = args.at(-1)![1] + 1) {
      const open = this.spaces(i)
      const end = this.brace(open, limit)
      if (end < 0) return null
      args.push([open + 1, end])
    }
    return { options, args, to: i }
  }

  private span(from: number, name: string, start: number, end: number, to: number, depth: number, more: Partial<Node> = {}, block = false): number {
    const outer = this.nodes
    this.nodes = []
    const { hasText, ended } = this
    this.hasText = true
    this.ended = false
    this.read(start, end, depth + 1)
    const children = this.nodes
    this.nodes = outer
    this.hasText = hasText
    this.ended = ended
    const node = { name, start, end, children, ...more }
    return block ? this.block('span', from, to, node) : this.inline('span', from, to, node)
  }

  private command(i: number, limit: number, depth: number): number {
    const { s } = this
    const word = test(/\\([a-zA-Z@]+)\*?/y, s, i)
    if (!word) return this.symbol(i, limit)
    const name = word[1]
    const after = i + word[0].length
    const source = (to = after) => { this.add('source', i, Math.min(to, limit), { name }); return Math.min(to, limit) }
    if (after > limit || depth > deepest) return source()

    if (name === 'begin') return depth ? this.unknown(i, after, limit) : this.begin(i, limit)
    if (name === 'end') return depth ? this.unknown(i, after, limit) : this.end(i)
    const verb = this.closed.get(i)
    if (verb !== undefined && /^(verb|lstinline)$/.test(name)) {
      const open = test(/\\(?:verb\*?|lstinline(?:\[[^\]\n]{0,300}\])?)./y, s, i)![0].length
      return this.inline('code', i, verb, { text: s.slice(i + open, verb - 1) })
    }

    const level = headings.indexOf(name) >= 0 ? headings.indexOf(name) + 1 : otherHeadings[name]
    if (Object.hasOwn(spans, name) || level) {
      const found = this.args(after, limit, 1)
      if (!found) return source()
      const [[start, end]] = found.args
      if (!level && !/^(caption|title|subtitle|author|institute|date)$/.test(name)) return this.span(i, spans[name], start, end, found.to, depth, { options: [name] })
      if (level && !depth) {
        // A list or quotation that was never closed should not swallow the rest of the document.
        const kept = this.frames.filter(f => !lists.has(f.name) && !quotes.has(f.name))
        if (kept.length !== this.frames.length) this.setFrames(i, kept)
      }
      return this.span(i, level ? 'heading' : spans[name], start, end, found.to, depth, { options: [name], n: level ?? 0 }, !depth)
    }
    if (/cite/i.test(name) && !notCitations.test(name)) {
      const texts: string[] = []
      const options: string[] = []
      let to = after
      do {
        const found = this.args(to, limit, 1)
        if (!found) break
        texts.push(s.slice(...found.args[0]))
        options.push(...found.options)
        to = found.to
      } while (/cites$/.test(name))
      return texts.length ? this.inline('cite', i, to, { name, text: texts.join(','), options }) : source()
    }
    if (references.has(name)) {
      const found = this.args(after, limit, 1)
      return found ? this.inline('ref', i, found.to, { name, text: s.slice(...found.args[0]) }) : source()
    }
    if (name === 'label') {
      const found = this.args(after, limit, 1)
      return found ? this.add('label', i, found.to, { text: s.slice(...found.args[0]) }) : source()
    }
    if (name === 'url' || name === 'nolinkurl') {
      const found = this.args(after, limit, 1)
      return found ? this.inline('link', i, found.to, { text: s.slice(...found.args[0]), start: found.args[0][0], end: found.args[0][1] }) : source()
    }
    if (name === 'href') {
      const found = this.args(after, limit, 2)
      return found ? this.span(i, 'link', ...found.args[1], found.to, depth, { text: s.slice(...found.args[0]) }) : source()
    }
    if (name === 'includegraphics') {
      const found = this.args(after, limit, 1)
      return found ? this.inline('image', i, found.to, { text: s.slice(...found.args[0]).trim(), options: found.options }) : source()
    }
    if (/^(input|include|subfile)$/.test(name)) {
      const found = this.args(after, limit, 1)
      return found ? this.block('input', i, found.to, { name, text: s.slice(...found.args[0]).trim() }) : source()
    }
    if (name === 'item' && !depth) return this.item(i, after, limit)
    if (notes.has(name) && !depth) {
      const found = name === 'printbibliography' || name === 'bibliography' ? this.args(after, limit, name === 'bibliography' ? 1 : 0) : null
      return this.block('note', i, found?.to ?? after, { name })
    }
    const accent = test(/\\[cvuHkr](?:\s*\{\\?[a-zA-Z]\}|[ \t]+[a-zA-Z](?![a-zA-Z]))/y, s, i)
    if (accent) return this.inline('char', i, i + accent[0].length, { text: plain(accent[0]) })
    // These take no star, so one after them is text.
    const bare = i + 1 + name.length
    if (name === 'today') return this.inline('char', i, bare + (s.startsWith('{}', bare) ? 2 : 0), { name })
    if (Object.hasOwn(symbols, name)) return this.inline('char', i, bare + test(/(?:\{\}|[ \t]+)?/y, s, bare)![0].length, { text: symbols[name] })
    return this.unknown(i, after, limit)
  }

  /** Any other command, with the arguments that follow it directly. */
  private unknown(i: number, to: number, limit: number): number {
    for (;;) {
      const end = this.s[to] === '[' ? this.bracket(to, limit) : this.brace(to, limit)
      if (end < 0) break
      to = end + 1
    }
    return this.add('source', i, Math.min(to, limit))
  }

  private symbol(i: number, limit: number): number {
    const { s } = this
    const c = s[i + 1]
    if (c === '(' || c === '[') {
      const end = this.closing(i + 2, limit, c === '(' ? '\\)' : '\\]')
      return end < 0 ? this.add('source', i, Math.min(limit, i + 2)) : this.maths(i, i + 2, end, end + 2, c === '[')
    }
    if (c === '\\') {
      const m = test(/\\\\\*?(?:\[[^\]\n]{0,20}\])?/y, s, i)!
      this.ended = true
      return this.add('break', i, Math.min(limit, i + m[0].length))
    }
    const accent = test(/\\["'`^~=.][ \t]*(?:\{\\?[a-zA-Z]\}|\\?[a-zA-Z])/y, s, i)
    if (accent && i + accent[0].length <= limit) return this.inline('char', i, i + accent[0].length, { text: plain(accent[0]) })
    if (c && i + 2 <= limit && Object.hasOwn(escaped, c)) return this.inline('char', i, i + 2, { text: escaped[c] })
    return this.add('source', i, Math.min(limit, c && c !== '\n' ? i + 2 : i + 1))
  }

  private begin(i: number, limit: number): number {
    const { s } = this
    const m = test(/\\begin\s*\{([^{}\n]*)\}/y, s, i)
    if (!m) return this.unknown(i, i + 6, limit)
    const name = m[1]
    const after = i + m[0].length
    const end = this.closed.get(i)
    if (end !== undefined) return this.block(tables.has(name) ? 'table' : name === 'comment' ? 'comment' : raw.has(name) ? 'verbatim' : 'source', i, end, { name, text: s.slice(i, end), start: after })
    if (isMath(name)) {
      const close = this.closing(after, limit, `\\end{${name}}`)
      return close < 0 ? this.add('source', i, after) : this.maths(i, after, close, close + name.length + 6, name !== 'math', name)
    }
    if (!name || name === 'document' || tables.has(name) || drawings.has(name)) {
      const to = this.unknown(i, after, limit)
      this.ended = true
      return to
    }
    if (this.frames.length >= mostFrames) return this.add('source', i, after)
    this.setFrames(i, [...this.frames, { name, items: 0 }])
    const beamer = /^(frame|block|alertblock|exampleblock)$/.test(name)
    let to = after
    const options: string[] = []
    for (;;) {
      if (beamer && s[to] === '<') { const close = test(/<[^<>\n]*>/y, s, to); if (!close) break; to += close[0].length; continue }
      const close = s[to] === '[' ? this.bracket(to, limit) : beamer ? -1 : this.brace(to, limit)
      if (close < 0) break
      if (s[to] === '[') options.push(s.slice(to + 1, close))
      to = close + 1
    }
    const title = beamer ? this.brace(to, limit) : -1
    if (title >= 0) return this.span(i, 'frame', to + 1, title, title + 1, 0, { options: [name] }, true)
    return this.block('begin', i, to, { name, options })
  }

  private end(i: number): number {
    const m = test(/\\end\s*\{([^{}\n]*)\}/y, this.s, i)
    if (!m) return this.unknown(i, i + 4, i + 4)
    const to = i + m[0].length
    const at = this.frames.findLastIndex(f => f.name === m[1])
    if (at >= 0) this.setFrames(i, this.frames.slice(0, at))
    return this.block(at < 0 ? 'source' : 'end', i, to, { name: m[1] })
  }

  private item(i: number, after: number, limit: number): number {
    const at = this.frames.findLastIndex(f => lists.has(f.name))
    if (at < 0) return this.unknown(i, after, limit)
    const frame = { ...this.frames[at], items: this.frames[at].items + 1 }
    this.setFrames(i, [...this.frames.slice(0, at), frame])
    const last = this.nodes.at(-1)
    if (last?.kind === 'indent' && last.to === i) this.nodes.pop()
    this.hasText = true
    this.ended = false
    const open = after + test(/[ \t]*/y, this.s, after)![0].length
    const close = this.bracket(open, limit)
    if (close >= 0) {
      const from = this.nodes.length
      const to = close + 1 + test(/[ \t]*/y, this.s, close + 1)![0].length
      this.span(i, 'term', open + 1, close, to, 0)
      if (last?.kind === 'indent' && last.to === i) this.nodes[from].from = last.from
      return to
    }
    const depth = this.frames.filter(f => f.name === frame.name).length
    return this.add('item', last?.kind === 'indent' && last.to === i ? last.from : i, open, { name: frame.name, n: frame.items, start: i, options: [String(depth)] })
  }

  /** Title, author and date are shown; the rest of the preamble is kept in `setup` nodes. */
  setup(end: number) {
    const { s } = this
    const shown: Node[] = []
    const pattern = /%[^\n]*|\\(?:(title|subtitle|author|institute|date)(?=\s*[[{])|[\s\S])/g
    for (let m; (m = pattern.exec(s)) && m.index < end; ) {
      if (!m[1]) continue
      this.nodes = []
      const to = this.command(m.index, end, 0)
      const [node] = this.nodes
      pattern.lastIndex = Math.max(pattern.lastIndex, to)
      if (node?.kind !== 'span') continue
      let line = m.index
      while (line > 0 && /[ \t]/.test(s[line - 1])) line--
      const rest = test(/[ \t]*(?=\n)/y, s, to)
      if (rest && (line === 0 || s[line - 1] === '\n')) {
        node.lines = [line, to + rest[0].length]
        shown.push(node)
      }
    }
    this.nodes = []
    let at = 0
    for (const node of shown) {
      if (node.lines![0] > at) this.add('setup', at, node.lines![0] - 1, { n: at })
      if (node.lines![0] < node.from) this.add('indent', node.lines![0], node.from)
      this.nodes.push(node)
      at = node.lines![1] + 1
    }
    if (at <= end) this.add('setup', at, end, { n: at })
  }
}

/** The part before the text of a document, when `text` is a main file. */
function preamble(text: string): Chunk | 'open' | null {
  let i = 0
  for (;;) {
    i += test(/\s*/y, text, i)![0].length
    if (text[i] !== '%') break
    const line = text.indexOf('\n', i)
    if (line < 0) return null
    i = line
  }
  if (!test(/\\(documentclass|RequirePackage|PassOptionsTo|NeedsTeXFormat|DocumentMetadata)/y, text, i)) return null
  const pattern = /%[^\n]*|\\(?:begin\s*\{document\}|[\s\S])/g
  pattern.lastIndex = i
  let m
  while ((m = pattern.exec(text)) && m[0].length < 7 || m?.[0][0] === '%') { /* keep looking */ }
  if (!m) return 'open'
  const rest = test(/[ \t]*(?:%[^\n]*)?(?=\n|$)/y, text, pattern.lastIndex)
  if (!rest) return null
  const end = pattern.lastIndex + rest[0].length
  const length = end + test(/(?:\n[ \t]*(?=\n))*\n?/y, text, end)![0].length
  const s = text.slice(0, length)
  const reader = new Reader(s, extent(s, 0, new Map(), true).closed, [])
  reader.setup(end)
  return { length, before: [], after: [], nodes: reader.nodes, frames: [[0, []]], lines: shownLines(s, reader.nodes, length === text.length), loose: false }
}

function shownLines(s: string, nodes: Node[], last: boolean): Chunk['lines'] {
  const lines: Chunk['lines'] = []
  // Joins inside styled text count as well.
  const joins: Node[] = []
  const gather = (list: Node[]) => { for (const node of list) if (node.kind === 'join') joins.push(node); else gather(node.children) }
  gather(nodes)
  let n = 0
  for (let at = 0; at < s.length || (last && at === s.length); ) {
    while (n < joins.length && joins[n].to < at) n++
    const hidden = n < joins.length && joins[n].from < at
    const next = s.indexOf('\n', at)
    if (!hidden) lines.push({ at, blank: !s.slice(at, next < 0 ? s.length : next).trim() })
    if (next < 0) break
    at = next + 1
  }
  return lines
}

function chunkAt(text: string, from: number, frames: Frame[], pairs: PairsOf): Chunk {
  const { end, closed, loose } = extent(text, from, pairs)
  const s = text.slice(from, end)
  const reader = new Reader(s, closed, frames)
  reader.read(0, s.length, 0)
  return { length: s.length, before: frames, after: reader.frames, nodes: reader.nodes, frames: reader.snapshots, lines: shownLines(s, reader.nodes, end === text.length), loose }
}

const sameFrames = (a: Frame[], b: Frame[]) => a === b || (a.length === b.length && a.every((f, i) => f.name === b[i].name && f.items === b[i].items))
const withStarts = (chunks: Chunk[]): Scan => {
  const starts: number[] = []
  let at = 0
  for (const c of chunks) { starts.push(at); at += c.length }
  return { chunks, starts }
}

export function scan(text: string): Scan { return rescan(null, text, 0, 0, 0).scan }

/**
 * Reads the document again after the text up to `toB` changed; `toA` is where that was before.
 * Says which chunks are new or may have moved.
 */
export function rescan(old: Scan | null, text: string, from: number, toA: number, toB: number): { scan: Scan; first: number; last: number } {
  let first = 0
  if (old) {
    first = Math.max(0, indexAt(old, from) - 1)
    const loose = old.chunks.findIndex(c => c.loose)
    if (loose >= 0) first = Math.min(first, loose)
  }
  let head = first === 0 ? preamble(text) : null
  const pairs: PairsOf = new Map()
  let chunks = old?.chunks.slice(0, first) ?? []
  let at = first ? old!.starts[first] : 0
  let frames = chunks.at(-1)?.after ?? []
  if (head && head !== 'open') { chunks = [head]; at = head.length }
  const isMain = first > 0 && old!.chunks[0].nodes.some(n => n.kind === 'setup')
  let next = first
  while (at < text.length || !chunks.length) {
    if (old && at >= toB) {
      const before = at - toB + toA
      while (next < old.starts.length && old.starts[next] < before) next++
      if (old.starts[next] === before && sameFrames(old.chunks[next].before, frames)) {
        const last = chunks.length
        return { scan: withStarts([...chunks, ...old.chunks.slice(next)]), first, last }
      }
    }
    const chunk = chunkAt(text, at, frames, pairs)
    // The start of a document further down turns everything above it into its preamble.
    if (first > 0 && !isMain && chunk.nodes.some(n => n.kind === 'source' && /^\\begin\s*\{document\}/.test(text.slice(at + n.from, at + n.to)))) {
      head = preamble(text)
      if (head && head !== 'open') return rescan(null, text, 0, 0, 0)
    }
    if (head === 'open' && !chunks.length) chunk.loose = true
    chunks.push(chunk)
    at += chunk.length
    frames = chunk.after
    if (!chunk.length) break
  }
  return { scan: withStarts(chunks), first, last: chunks.length - 1 }
}

/** The chunk that holds a position. */
export const indexAt = ({ starts }: Scan, pos: number): number => lastUpTo(starts, x => x, pos)
/** The last of a sorted list that is not past a position, or the first. */
export function lastUpTo<T>(list: T[], place: (item: T) => number, pos: number): number {
  let low = 0
  let high = list.length - 1
  while (low < high) {
    const middle = (low + high + 1) >> 1
    if (place(list[middle]) <= pos) low = middle
    else high = middle - 1
  }
  return low
}
export const framesAt = (chunk: Chunk, at: number): Frame[] => chunk.frames[lastUpTo(chunk.frames, f => f[0], at)]?.[1] ?? chunk.before

/** Reads a piece of text on its own, such as a table cell. */
export function scanInline(text: string): Node[] {
  const reader = new Reader(text, extent(text, 0, new Map(), true).closed, [])
  reader.read(0, text.length, 1)
  return reader.nodes
}

export interface Cell { from: number; to: number; text: string; columns: number; align: string }
export interface Row { cells: Cell[]; ruled: boolean }

/** Splits a `tabular` into rows and cells. `ruled` marks a line above the row; a last empty row can hold the line below the table. */
export function readTable(source: string): Row[] {
  let i = test(/\\begin\s*\{[^}]*\}/y, source, 0)?.[0].length ?? 0
  const body = extent(source, i, new Map(), true).closed
  const closed = new Map([...body].map(([a, b]) => [a + i, b + i]))
  const wide = /^\\begin\s*\{(tabular\*|tabularx|tabulary)\}/.test(source)
  let columns = ''
  for (let groups = wide ? 2 : 1; i < source.length; ) {
    i += test(/\s*/y, source, i)![0].length
    if (source[i] === '[') { const end = source.indexOf(']', i); if (end < 0) break; i = end + 1; continue }
    const end = source[i] === '{' && groups ? closed.get(i) : undefined
    if (end === undefined) break
    columns = source.slice(i + 1, end)
    i = end + 1
    groups--
  }
  const aligns = columns.replace(/[@!><]\{[^{}]*\}|\*\{\d+\}/g, '').replace(/[pmbwX](?:\{[^{}]*\})*/g, 'l').replace(/[^lcrS]/g, '')
  const stop = source.lastIndexOf('\\end')
  const end = stop > i ? stop : source.length
  const rows: Row[] = []
  let row: Row = { cells: [], ruled: false }
  let from = i
  let column = 0
  /** Nothing has been typed in the cell so far. */
  let isEmpty = true
  const finishCell = (to: number) => {
    let text = source.slice(from, to)
    const lead = /^\s*/.exec(text)![0].length
    let at = from + lead
    text = text.trim()
    let span = 1
    let align = aligns[column] ?? 'l'
    const multi = /^\\multicolumn\s*\{(\d{1,3})\}\s*\{([^{}]*)\}\s*(?=\{)/.exec(text)
    const close = multi && closed.get(at + multi[0].length)
    if (multi && close !== null && close !== undefined) {
      span = Math.min(100, Math.max(1, Number(multi[1])))
      align = /[lcr]/.exec(multi[2])?.[0] ?? align
      const open = at + multi[0].length + 1
      text = source.slice(open, close)
      at = open
    }
    row.cells.push({ from: at, to: at + text.length, text, columns: span, align })
    column += span
    isEmpty = true
  }
  const finishRow = () => { rows.push(row); row = { cells: [], ruled: false }; column = 0 }
  while (i < end) {
    const c = source[i]
    if (c === '%') {
      const line = source.indexOf('\n', i)
      // Keep comments out of the cell when nothing has been typed in it yet.
      i = line < 0 ? end : line + 1
      if (isEmpty) from = i
    } else if (c === '{') { i = (closed.get(i) ?? i) + 1; isEmpty = false }
    else if (c === '&') { finishCell(i); from = ++i }
    else if (c === '\\') {
      const rule = test(/\\(?:hline|toprule|midrule|bottomrule|endhead|endfirsthead|endfoot|endlastfoot|addlinespace|cline|cmidrule)(?![a-zA-Z])(?:\([^)]{0,99}\))?(?:\[[^\]]{0,99}\])?(?:\([^)]{0,99}\))?(?:\{[^{}]*\})?/y, source, i)
      if (rule && isEmpty) {
        if (!/\\(end|add|c)/.test(rule[0])) row.ruled = true
        from = i += rule[0].length
      } else if (source[i + 1] === '\\') {
        finishCell(i)
        finishRow()
        i += test(/\\\\\*?(?:\[[^\]\n]*\])?/y, source, i)![0].length
        from = i
      } else { i = closed.get(i) ?? i + 2; isEmpty = false }
    } else { if (!/\s/.test(c)) isEmpty = false; i++ }
  }
  if (row.cells.length || source.slice(from, end).trim()) { finishCell(end); finishRow() } else if (row.ruled) finishRow()
  return rows
}
