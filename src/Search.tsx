import { useDeferredValue, useMemo, useState } from 'react'
import type { ProjectStore } from './store.ts'

const limit = 500

export function Search({ store }: { store: ProjectStore }) {
  const [query, setQuery] = useState('')
  const [replacement, setReplacement] = useState('')
  const [matchCase, setMatchCase] = useState(false)
  const [done, setDone] = useState<{ text: string; undo: Map<string, { before: string; after: string }> } | null>(null)
  const wanted = useDeferredValue(query)
  const pattern = useMemo(() => (wanted ? new RegExp(wanted.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), matchCase ? 'g' : 'gi') : null), [wanted, matchCase])
  const texts = [...store.sources.values()].map(s => s.content).join('\0')
  const results = useMemo(() => {
    const found: { path: string; hits: { line: number; before: string; match: string; after: string }[] }[] = []
    let total = 0
    if (pattern) for (const [path, { content }] of [...store.sources].sort(([a], [b]) => a.localeCompare(b))) {
      const hits: (typeof found)[0]['hits'] = []
      content.split('\n').forEach((text, i) => {
        for (const m of text.matchAll(pattern)) {
          total++
          if (total <= limit) hits.push({ line: i + 1, before: text.slice(Math.max(0, m.index - 24), m.index).trimStart(), match: m[0], after: text.slice(m.index + m[0].length, m.index + 80) })
        }
      })
      if (hits.length) found.push({ path, hits })
    }
    return { found, total }
  }, [pattern, texts])

  const replaceAll = () => {
    if (!pattern) return
    const { total, found } = results
    const undo = new Map<string, { before: string; after: string }>()
    for (const { path } of found) {
      const before = store.content(path)!
      const after = before.replace(pattern, () => replacement)
      undo.set(path, { before, after })
      store.edit(path, after)
    }
    setDone({ text: `Replaced ${total} in ${found.length} ${found.length === 1 ? 'file' : 'files'}.`, undo })
  }
  const undoAll = () => {
    const changed = [...done!.undo].filter(([path, { before, after }]) => {
      if (store.content(path) !== after) return true
      store.edit(path, before)
      return false
    }).map(([path]) => path)
    setDone({ text: changed.length ? `Not undone in ${changed.join(', ')}, which changed since.` : 'Undone.', undo: new Map() })
  }

  return (
    <section className="block fill">
      <header><h2>Search</h2></header>
      <div className="form">
        <input autoFocus aria-label="Find in all files" placeholder="Find in all files" value={query} spellCheck={false} onChange={e => { setQuery(e.target.value); setDone(null) }} />
        <input aria-label="Replace with" placeholder="Replace with" value={replacement} spellCheck={false} onChange={e => setReplacement(e.target.value)} />
        <div className="between">
          <label className="check"><input type="checkbox" checked={matchCase} onChange={e => setMatchCase(e.target.checked)} /> Match case</label>
          <button className="button" disabled={!results.total || store.conflicts.size > 0} onClick={replaceAll}>Replace all</button>
        </div>
        <p className="note" role="status">{done ? <>{done.text} {done.undo.size > 0 && <button className="link" onClick={undoAll}>Undo</button>}</> : (query ? `${results.total} ${results.total === 1 ? 'match' : 'matches'}${results.total > limit ? `, showing ${limit}` : ''}` : '')}</p>
      </div>
      <div className="scroll">
        {results.found.map(({ path, hits }) => (
          <div key={path} className="group">
            <h3>{path}</h3>
            <ul>{hits.map((h, i) => <li key={i}><button className="hit" onClick={() => store.open(path, h.line)}><span className="note">{h.line}</span><span className="name">{h.before}<mark>{h.match}</mark>{h.after}</span></button></li>)}</ul>
          </div>
        ))}
      </div>
    </section>
  )
}
