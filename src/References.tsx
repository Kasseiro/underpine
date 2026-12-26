import { Plus } from 'lucide-react'
import { useState } from 'react'
import { balanced, parseBib, plain, putEntry, removeEntry, shortAuthors, suggestKey, yearOf, type EntryDraft } from '../shared/bibtex.ts'
import { api } from './api.ts'
import { Dialog } from './Dialog.tsx'
import { notices, type LibraryEntry, type ProjectStore } from './store.ts'

const types: Record<string, string[]> = {
  article: ['author', 'title', 'journal', 'year', 'volume', 'number', 'pages', 'doi'],
  book: ['author', 'title', 'publisher', 'year', 'edition', 'isbn'],
  inproceedings: ['author', 'title', 'booktitle', 'year', 'pages', 'publisher', 'doi'],
  incollection: ['author', 'title', 'booktitle', 'editor', 'publisher', 'year', 'pages'],
  phdthesis: ['author', 'title', 'school', 'year'],
  mastersthesis: ['author', 'title', 'school', 'year'],
  techreport: ['author', 'title', 'institution', 'year', 'number'],
  online: ['author', 'title', 'url', 'urldate', 'year'],
  misc: ['author', 'title', 'howpublished', 'year', 'url', 'note'],
}
const typeNames: Record<string, string> = {
  article: 'Journal article', book: 'Book', inproceedings: 'Conference paper', incollection: 'Book chapter', phdthesis: 'PhD thesis',
  mastersthesis: "Master's thesis", techreport: 'Report', online: 'Website', misc: 'Other',
}
const labels: Record<string, string> = { booktitle: 'Book or proceedings title', doi: 'DOI', isbn: 'ISBN', url: 'URL', urldate: 'Date visited (YYYY-MM-DD)', howpublished: 'How published', journaltitle: 'Journal', eprint: 'Eprint ID' }
const label = (field: string) => labels[field] ?? field[0].toUpperCase() + field.slice(1)

type Editing = { draft: EntryDraft; old?: LibraryEntry }
type Filter = 'all' | 'missing' | 'unused' | 'duplicates'

export function References({ store }: { store: ProjectStore }) {
  const { entries, uses, missing, unused, duplicates } = store.library
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<Editing | null>(null)
  const words = plain(query).toLowerCase().split(/\s+/).filter(Boolean)
  const matches = (e: LibraryEntry) => { const text = plain(`${e.key} ${e.type} ${Object.values(e.fields).join(' ')}`).toLowerCase(); return words.every(w => text.includes(w)) }
  const shown = (filter === 'unused' ? unused : filter === 'duplicates' ? duplicates.flat() : entries).filter(matches)
  const filters: [Filter, string, number][] = [['all', 'All', entries.length], ['missing', 'Missing', missing.length], ['unused', 'Unused', unused.length], ['duplicates', 'Duplicates', duplicates.length]]

  return (
    <section className="block fill">
      <header><h2>References</h2><button className="button" onClick={() => setAdding(true)}><Plus size={14} /> Add</button></header>
      <div className="form">
        <input aria-label="Search references" placeholder="Search author, title, year or key" value={query} spellCheck={false} onChange={e => setQuery(e.target.value)} />
        <div className="filters" role="group" aria-label="Show">
          {filters.map(([id, name, n]) => <button key={id} aria-pressed={filter === id} onClick={() => setFilter(id)}>{name} <span className={(id === 'missing' || id === 'duplicates') && n ? 'bad' : 'note'}>{n}</span></button>)}
        </div>
      </div>
      <ul className="scroll">
        {filter === 'missing' ? missing.filter(m => words.every(w => m.key.toLowerCase().includes(w))).map(m => (
          <li key={m.key} className="reference">
            <button className="row" onClick={() => store.open(m.path, m.line)}><strong>{m.key}</strong><span className="note">Cited in {m.path}, line {m.line}</span></button>
            <button className="link" onClick={() => setEditing({ draft: { type: 'article', key: m.key, fields: {} } })}>Create this reference</button>
          </li>
        )) : shown.map(e => (
          <li key={`${e.path}:${e.start}`}>
            <button className="row" onClick={() => setEditing({ draft: { type: e.type, key: e.key, fields: { ...e.fields }, raw: e.raw }, old: e })}>
              <strong>{plain(e.fields.title ?? '') || e.key}</strong>
              <span>{[shortAuthors(e), yearOf(e)].filter(Boolean).join(', ') || 'No author or year'}</span>
              <span className="note">{e.key}{uses.has(e.key) ? `, cited ${uses.get(e.key)}×` : ', not cited'}</span>
            </button>
          </li>
        ))}
        {(filter === 'missing' ? !missing.length : !shown.length) && <li className="note pad">{{
          all: entries.length ? 'No reference matches your search.' : 'No references yet. Add one with a DOI, arXiv ID or ISBN.',
          missing: 'Every citation has a reference.', unused: 'Every reference is cited.', duplicates: 'No duplicates found.',
        }[query && entries.length ? 'all' : filter]}</li>}
      </ul>
      {adding && <Add store={store} onClose={() => setAdding(false)} onFound={draft => { setAdding(false); setEditing({ draft }) }} />}
      {editing && <Edit store={store} editing={editing} onClose={() => setEditing(null)} />}
    </section>
  )
}

function Add({ store, onClose, onFound }: { store: ProjectStore; onClose: () => void; onFound: (e: EntryDraft) => void }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const taken = () => new Set(store.library.entries.map(e => e.key))

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (text.includes('@')) {
      const pasted = parseBib(text)
      if (!pasted.length) return setError('That BibTeX could not be read. Check for a missing brace or comma.')
      if (pasted.length === 1) return onFound(pasted[0])
      const path = await target(store)
      if (!path) return
      const keys = taken()
      const fresh = pasted.filter(p => !keys.has(p.key) && keys.add(p.key))
      store.edit(path, fresh.reduce((all, p) => putEntry(all, p), store.content(path)!))
      notices.show(`Added ${fresh.length} references to ${path}.${fresh.length < pasted.length ? ` Skipped ${pasted.length - fresh.length} with a key you already have.` : ''}`)
      return onClose()
    }
    setBusy(true)
    try {
      const entry = parseBib((await api.lookup(text)).bibtex)[0]
      onFound({ ...entry, key: suggestKey(entry, taken()) })
    } catch (e) { setError((e as Error).message) }
    setBusy(false)
  }

  return (
    <Dialog title="Add a reference" onClose={onClose}>
      <form onSubmit={submit}>
        <label className="field"><span>DOI, arXiv ID, ISBN or BibTeX</span><textarea autoFocus rows={4} value={text} spellCheck={false} aria-describedby="add-error"
          onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !text.includes('@')) { e.preventDefault(); e.currentTarget.form!.requestSubmit() } }} /></label>
        <p id="add-error" role="alert" className="bad">{error}</p>
        <footer>
          <button type="button" className="button push" onClick={() => onFound({ type: 'article', key: '', fields: {} })}>Fill in by hand</button>
          <button type="button" className="button" onClick={onClose}>Cancel</button>
          <button className="button primary" disabled={busy || !text.trim()}>{busy ? 'Looking up…' : 'Continue'}</button>
        </footer>
      </form>
    </Dialog>
  )
}

/** The .bib file new references go into; makes one when the project has none. */
async function target(store: ProjectStore): Promise<string | null> {
  const existing = [...store.sources.keys()].filter(p => /\.bib$/i.test(p)).sort()[0]
  if (existing) return existing
  if (!await store.change(() => store.api.create('references.bib', 'file')) || store.content('references.bib') === undefined) return null
  notices.show('Created references.bib. Add \\addbibresource{references.bib} to your preamble to use it.')
  return 'references.bib'
}

function Edit({ store, editing: { draft, old }, onClose }: { store: ProjectStore; editing: Editing; onClose: () => void }) {
  const [type, setType] = useState(draft.type)
  const [key, setKey] = useState(draft.key)
  const [fields, setFields] = useState(draft.fields)
  const [extra, setExtra] = useState('')
  const [error, setError] = useState('')
  const has = (f: string) => Object.hasOwn(fields, f)
  // BibLaTeX spells some fields differently; do not offer both spellings.
  const names = [...new Set([...(types[type] ?? ['author', 'title', 'year']).filter(f => !(f === 'journal' && has('journaltitle')) && !(f === 'year' && has('date'))), ...Object.keys(fields)])]

  const current = () => old && parseBib(store.content(old.path) ?? '').filter(e => e.key === old.key).find((e, _, all) => all.length === 1 || e.start === old.start)

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    const others = store.library.entries.filter(x => !(old && x.path === old.path && x.start === old.start))
    const finalKey = key.trim() || suggestKey({ fields }, new Set(others.map(x => x.key)))
    if (/[\s,{}()"=#%~\\]/.test(finalKey)) return setError('The citation key cannot contain spaces, commas, braces or any of ( ) " = # % ~ \\.')
    if (finalKey !== old?.key && others.some(x => x.key === finalKey)) return setError(`Another reference already uses the key ${finalKey}.`)
    const broken = Object.entries(fields).find(([, v]) => !balanced(v))
    if (broken) return setError(`The braces in ${label(broken[0])} do not match up.`)
    const entry = { type, key: finalKey, fields, raw: draft.raw }
    if (old) {
      const now = current()
      if (!now) return setError('This reference was changed or removed in the file while you were editing. Close and open it again.')
      store.edit(old.path, putEntry(store.content(old.path)!, entry, now))
      const cited = store.library.uses.get(old.key)
      if (finalKey !== old.key && cited) notices.show(`The key changed. ${cited} ${cited === 1 ? 'citation still uses' : 'citations still use'} ${old.key}.`)
    } else {
      const path = await target(store)
      if (!path) return
      store.edit(path, putEntry(store.content(path)!, entry))
    }
    onClose()
  }
  const remove = () => {
    const now = current()
    if (old && now) {
      const before = store.content(old.path)!
      store.edit(old.path, removeEntry(before, now))
      notices.show(`Removed ${old.key} from ${old.path}.`)
    }
    onClose()
  }

  return (
    <Dialog title={old ? 'Edit reference' : 'New reference'} onClose={onClose} wide>
      <form onSubmit={save}>
        <div className="fields">
          <label className="field"><span>Type</span><select value={type} onChange={e => setType(e.target.value)}>{[...new Set([...Object.keys(types), type])].map(t => <option key={t} value={t}>{typeNames[t] ?? t}</option>)}</select></label>
          <label className="field"><span>Citation key</span><input value={key} placeholder={suggestKey({ fields }, new Set())} spellCheck={false} onChange={e => setKey(e.target.value)} /></label>
          {names.map(f => (
            <label key={f} className={`field ${/^(author|title|editor|booktitle|abstract|journal|url|note)$/.test(f) ? 'full' : ''}`}>
              <span>{label(f)}{f === 'author' && ' (separate with “and”)'}</span>
              {f === 'abstract' ? <textarea rows={4} value={fields[f]} onChange={e => setFields({ ...fields, [f]: e.target.value })} />
                : <input value={fields[f] ?? ''} spellCheck={f === 'title'} onChange={e => setFields({ ...fields, [f]: e.target.value })} />}
            </label>
          ))}
          <label className="field full"><span>Add another field</span>
            <div className="inline"><input value={extra} placeholder="keywords" spellCheck={false} onChange={e => setExtra(e.target.value)} />
              <button type="button" className="button" disabled={!/^[a-zA-Z][\w-]*$/.test(extra)} onClick={() => { const f = extra.toLowerCase(); setFields({ [f]: '', ...fields }); setExtra('') }}>Add field</button></div></label>
        </div>
        <p role="alert" className="bad">{error}</p>
        <footer>
          {old && <button type="button" className="button push" onClick={remove}>Remove</button>}
          <button type="button" className="button" onClick={onClose}>Cancel</button>
          <button className="button primary">Save</button>
        </footer>
      </form>
    </Dialog>
  )
}
