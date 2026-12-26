import type { BibEntry } from './bibtex.ts'
import type { ProjectIndex } from './latex.ts'

const list = (text?: string) => text?.split(',').map(s => s.trim()) ?? []

/** Compares what a document cites with the entries it has. */
export function matchCitations<T extends BibEntry>(index: ProjectIndex, entries: T[]) {
  const uses = new Map<string, number>()
  for (const c of index.citations) uses.set(c.name, (uses.get(c.name) ?? 0) + 1)
  // Entries can be used without a citation when another entry points at them.
  const linked = new Set(entries.flatMap(e => [e.fields.crossref, e.fields.xdata, e.fields.xref, e.fields.entryset].flatMap(list)))
  const keys = (e: T) => [e.key, ...list(e.fields.ids)]
  const known = new Set([...index.bibitems, ...entries.flatMap(keys)])
  const missing = new Map<string, { key: string; path: string; line: number }>()
  for (const { name: key, path, line } of index.citations) if (!known.has(key) && !missing.has(key)) missing.set(key, { key, path, line })
  return { uses, missing: [...missing.values()], unused: index.citesAll ? [] : entries.filter(e => !linked.has(e.key) && !keys(e).some(k => uses.has(k))) }
}
