export interface BibEntry {
  type: string
  key: string
  /** Field values without their outer braces or quotes. Names are lower case. */
  fields: Record<string, string>
  /** Field values exactly as written, so macros such as `month = jan` survive an edit. */
  raw: Record<string, string>
  start: number
  end: number
  /** Comment lines found between the fields. */
  comments: string[]
}

/** Index just past the group that opens at `i`, or -1. BibTeX counts braces even after a backslash. */
function skipBraces(text: string, i: number): number {
  let depth = 0
  for (; i < text.length; i++) {
    const c = text[i]
    if (c === '{') depth++
    else if (c === '}' && --depth === 0) return i + 1
  }
  return -1
}

function skipQuotes(text: string, i: number): number {
  let depth = 0
  for (i++; i < text.length; i++) {
    const c = text[i]
    if (c === '{') depth++
    else if (c === '}') depth--
    else if (c === '"' && depth === 0) return i + 1
  }
  return -1
}

function unwrap(raw: string): string {
  const t = raw.trim()
  if (t[0] === '{' && skipBraces(t, 0) === t.length) return t.slice(1, -1).trim()
  if (t[0] === '"' && skipQuotes(t, 0) === t.length) return t.slice(1, -1).trim()
  return t
}

export function parseBib(text: string): BibEntry[] {
  const entries: BibEntry[] = []
  const opener = /@([a-zA-Z]+)\s*([{(])/g
  let m: RegExpExecArray | null
  while ((m = opener.exec(text))) {
    const type = m[1].toLowerCase()
    const open = opener.lastIndex - 1
    const close = m[2] === '{' ? '}' : ')'
    if (type === 'comment' || type === 'string' || type === 'preamble') {
      const end = m[2] === '{' ? skipBraces(text, open) : -1
      if (end > 0) opener.lastIndex = end
      continue
    }
    let i = open + 1
    const keyPattern = m[2] === '{' ? /^\s*([^\s,{}"=]+)\s*(,|(?=\}))/ : /^\s*([^\s,{}()"=]+)\s*(,|(?=\)))/
    const keyMatch = keyPattern.exec(text.slice(i, i + 400))
    if (!keyMatch) continue
    i += keyMatch[0].length
    const entry: BibEntry = { type, key: keyMatch[1], fields: {}, raw: {}, comments: [], start: m.index, end: -1 }
    while (i < text.length) {
      while (i < text.length && /[\s,]/.test(text[i])) i++
      if (text[i] === close) { entry.end = i + 1; break }
      if (text[i] === '%') {
        const stop = text.indexOf('\n', i)
        if (stop < 0) break
        entry.comments.push(text.slice(i, stop).trimEnd())
        i = stop
        continue
      }
      const name = /^([^\s=,{}()"#%]+)\s*=\s*/.exec(text.slice(i, i + 200))
      if (!name) break
      i += name[0].length
      const from = i
      let broken = false
      while (i < text.length && text[i] !== ',' && text[i] !== close) {
        const next = text[i] === '{' ? skipBraces(text, i) : text[i] === '"' ? skipQuotes(text, i) : i + 1
        if (next < 0) { broken = true; break }
        i = next
      }
      if (broken) break
      const field = name[1].toLowerCase()
      entry.raw[field] = text.slice(from, i).trim()
      entry.fields[field] = unwrap(entry.raw[field])
    }
    // An unfinished entry is skipped, and scanning goes on right after its opening.
    if (entry.end < 0) continue
    entries.push(entry)
    opener.lastIndex = entry.end
  }
  return entries
}

export function balanced(value: string): boolean {
  let depth = 0
  for (let i = 0; i < value.length; i++) {
    if (value[i] === '{') depth++
    else if (value[i] === '}' && --depth < 0) return false
  }
  return depth === 0
}

/** The `@string` definitions in a piece of BibTeX, by name. */
export function parseStrings(text: string): Map<string, string> {
  const found = new Map<string, string>()
  for (const m of text.matchAll(/@string\s*(?=\{\s*([^\s=]+)\s*=)/gi)) {
    const open = m.index + m[0].length
    const end = skipBraces(text, open)
    if (end > 0) found.set(m[1].toLowerCase(), text.slice(m.index, end))
  }
  return found
}

export type EntryDraft = Pick<BibEntry, 'type' | 'key' | 'fields'> & { raw?: Record<string, string>; comments?: string[] }

export function formatEntry(e: EntryDraft): string {
  const names = Object.keys(e.fields).filter(n => e.fields[n].trim())
  const width = Math.max(0, ...names.map(n => n.length))
  const lines = (e.comments ?? []).map(c => `  ${c}`)
  lines.push(...names.map(n => {
    const raw = e.raw?.[n]
    const value = raw && unwrap(raw) === e.fields[n] ? raw : `{${e.fields[n].trim()}}`
    return `  ${n.padEnd(width)} = ${value},`
  }))
  return `@${e.type}{${e.key},\n${lines.join('\n')}${lines.length ? '\n' : ''}}`
}

/** Replaces `old` in the file, or appends when there is nothing to replace. Other text is left alone. */
export function putEntry(text: string, entry: EntryDraft, old?: BibEntry): string {
  if (old) return text.slice(0, old.start) + formatEntry(entry) + text.slice(old.end)
  const head = text.trimEnd()
  return (head ? head + '\n\n' : '') + formatEntry(entry) + '\n'
}

export function removeEntry(text: string, entry: BibEntry): string {
  return text.slice(0, entry.start) + text.slice(entry.end).replace(/^[ \t]*\r?\n(\r?\n)?/, '')
}

const accents: Record<string, string> = {
  '"': '\u0308', "'": '\u0301', '`': '\u0300', '^': '\u0302', '~': '\u0303',
  '=': '\u0304', '.': '\u0307', c: '\u0327', v: '\u030c', u: '\u0306', H: '\u030b', k: '\u0328', r: '\u030a',
}
const letters: Record<string, string> = {
  ss: 'ß', o: 'ø', O: 'Ø', l: 'ł', L: 'Ł', ae: 'æ', AE: 'Æ', oe: 'œ', OE: 'Œ', aa: 'å', AA: 'Å', i: 'ı',
}

/** Readable text for lists: accents resolved, braces and commands dropped. */
export function plain(value: string): string {
  return value
    .replace(/\\(["'`^~=.])\s*\{?\\?([a-zA-Z])\}?/g, (_, a, c) => c + accents[a])
    .replace(/\\([cvuHkr])(?:\s*\{\\?([a-zA-Z])\}|\s+([a-zA-Z]))/g, (_, a, c, d) => (c ?? d) + accents[a])
    .replace(/\\(ss|ae|AE|oe|OE|aa|AA|o|O|l|L|i)(?![a-zA-Z])\s?/g, (_, c) => letters[c])
    .replace(/\\([&%$#_])/g, '$1')
    .replace(/\\[a-zA-Z]+\s*/g, '')
    .replace(/[{}]/g, '')
    .replace(/---?/g, '–')
    .replace(/~/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .normalize('NFC')
}

export function familyNames(author: string): string[] {
  const names: string[] = []
  let depth = 0
  let from = 0
  for (const m of author.matchAll(/[{}]|\s+and\s+/gi)) {
    if (m[0] === '{') depth++
    else if (m[0] === '}') depth--
    else if (depth === 0) { names.push(author.slice(from, m.index)); from = m.index + m[0].length }
  }
  names.push(author.slice(from))
  return names.filter(n => n.trim()).map(a => {
    const name = a.trim()
    if (/^\{.*\}$/.test(name)) return plain(name)
    return name.includes(',') ? plain(name.split(',')[0]) : plain(name).split(' ').pop()!
  })
}

export function shortAuthors(e: Pick<BibEntry, 'fields'>): string {
  const names = familyNames(e.fields.author ?? e.fields.editor ?? '')
  if (names.length > 2) return `${names[0]} et al.`
  return names.join(' and ')
}

export const yearOf = (e: Pick<BibEntry, 'fields'>) =>
  e.fields.year || /\d{4}/.exec(e.fields.date ?? '')?.[0] || ''

export function suggestKey(e: Pick<BibEntry, 'fields'>, taken: Set<string>): string {
  const ascii = (s: string) => s.normalize('NFD').replace(/ø/g, 'o').replace(/ł/g, 'l').replace(/[^a-zA-Z0-9]/g, '').toLowerCase()
  const author = ascii(familyNames(e.fields.author ?? e.fields.editor ?? '')[0] ?? '') || 'ref'
  const skip = new Set(['a', 'an', 'the', 'on', 'of', 'in', 'to', 'for', 'and'])
  const word = plain(e.fields.title ?? '').split(/[\s\-–:]+/).map(ascii).find(w => w && !skip.has(w)) ?? ''
  const base = author + yearOf(e) + word
  let key = base
  for (let n = 0; taken.has(key); n++) key = base + (n < 26 ? String.fromCharCode(97 + n) : n)
  return key
}

/** Groups of entries that look like the same work: same key, same DOI, or same title, year and first author. */
export function findDuplicates<T extends BibEntry>(entries: T[]): T[][] {
  const parent = entries.map((_, i) => i)
  const root = (i: number): number => (parent[i] === i ? i : (parent[i] = root(parent[i])))
  const seen = new Map<string, number>()
  entries.forEach((e, i) => {
    const title = plain(e.fields.title ?? '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
    const marks = [`key:${e.key.toLowerCase()}`]
    if (e.fields.doi) marks.push(`doi:${e.fields.doi.toLowerCase().replace(/^https?:\/\/(dx\.)?doi\.org\//, '')}`)
    if (title.length > 8) marks.push(`title:${title}:${yearOf(e)}:${familyNames(e.fields.author ?? e.fields.editor ?? '')[0]?.toLowerCase() ?? ''}`)
    for (const mark of marks) {
      const other = seen.get(mark)
      if (other === undefined) seen.set(mark, i)
      else parent[root(i)] = root(other)
    }
  })
  const groups = new Map<number, T[]>()
  entries.forEach((e, i) => groups.set(root(i), [...(groups.get(root(i)) ?? []), e]))
  return [...groups.values()].filter(g => g.length > 1)
}
