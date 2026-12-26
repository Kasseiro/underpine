import { ChevronRight, FilePlus, FolderPlus, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import type { FileEntry } from '../shared/types.ts'
import { Ask, type Question } from './Dialog.tsx'
import { asPng, needsConverting } from './pictures.ts'
import { notices, report, useStore, type ProjectStore } from './store.ts'

const parentOf = (path: string) => path.split('/').slice(0, -1).join('/')
const nameOf = (path: string) => path.split('/').pop()!
const join = (folder: string, name: string) => (folder ? `${folder}/${name}` : name)

export function Files({ store }: { store: ProjectStore }) {
  const [closed, setClosed] = useState(new Set<string>())
  const [selected, setSelected] = useState('')
  const [question, setQuestion] = useState<Question | null>(null)
  const [dropping, setDropping] = useState(false)
  const picker = useRef<HTMLInputElement>(null)
  const active = selected && store.files.some(f => f.path === selected) ? selected : store.current
  const entry = store.files.find(f => f.path === active)
  const folder = entry?.kind === 'folder' ? entry.path : parentOf(active)

  const create = (kind: 'file' | 'folder') => setQuestion({
    title: kind === 'file' ? 'New file' : 'New folder', label: 'Name', value: folder ? folder + '/' : '', action: 'Create',
    run: async path => {
      if (kind === 'file' && !/\.[^/]+$/.test(path)) path += '.tex'
      if (await store.change(() => store.api.create(path, kind)) && kind === 'file') store.open(path)
    },
  })
  const upload = (list: Iterable<File>, to: string) => store.change(async () => {
    // One file that cannot be added should not hold back the rest.
    for (const file of list) {
      try {
        const made = needsConverting(file.name) ? await asPng(file) : file
        const { path } = await store.api.upload(join(to, made.name), made)
        if (/\.eps$/i.test(path)) notices.show(`${path} was added, but it only shows with XeLaTeX. Install Ghostscript and add it again to use it everywhere.`)
        else if (path !== join(to, file.name)) notices.show(`LaTeX cannot use ${file.name}, so it was added as ${path}.`)
      } catch (e) { report(e) }
    }
  })

  const choose = (f: FileEntry) => {
    setSelected(f.path)
    if (f.kind === 'file') store.open(f.path)
    else setClosed(old => { const next = new Set(old); if (!next.delete(f.path)) next.add(f.path); return next })
  }

  const branch = (parent: string, depth: number) => {
    const items = store.files.filter(f => parentOf(f.path) === parent)
      .sort((a, b) => Number(b.kind === 'folder') - Number(a.kind === 'folder') || a.path.localeCompare(b.path))
    return items.map(f => {
      const open = f.kind === 'folder' && !closed.has(f.path)
      return (
        <li key={f.path} draggable onDragStart={e => { e.stopPropagation(); e.dataTransfer.setData('text/underpine', f.path) }}
          onDragOver={e => { if (f.kind === 'folder') e.preventDefault() }}
          onDrop={e => { if (f.kind === 'folder') { e.preventDefault(); e.stopPropagation(); drop(e, f.path) } }}>
          <button className={`tree ${f.path === store.current ? 'active' : ''} ${f.path === active && f.path !== store.current ? 'marked' : ''}`} style={{ paddingLeft: 8 + depth * 14 }} aria-expanded={f.kind === 'folder' ? open : undefined} aria-current={f.path === store.current || undefined}
            onClick={() => choose(f)}
            onKeyDown={e => { if (e.key === 'F2') rename(f.path); if (e.key === 'Delete') remove(f.path) }}>
            <span className="twist">{f.kind === 'folder' && <ChevronRight size={14} className={open ? 'open' : ''} />}</span>
            <span className="name">{nameOf(f.path)}</span>
            {store.isDirty(f.path) && <span className="note">unsaved</span>}
            {f.path === store.config.mainFile && <span className="note">main</span>}
          </button>
          {open && <ul>{branch(f.path, depth + 1)}</ul>}
        </li>
      )
    })
  }

  const rename = (path: string) => setQuestion({ title: 'Rename or move', label: 'Path in the project', value: path, action: 'Rename', run: to => { if (to !== path) return store.move(path, to) } })
  const remove = (path: string) => setQuestion({
    title: `Delete ${nameOf(path)}?`, text: 'It moves to the .underpine/trash folder inside the project, so you can still get it back.', action: 'Delete',
    run: async () => { if (await store.change(() => store.api.trash(path))) notices.show(`Moved ${path} to the trash.`) },
  })
  const drop = (e: React.DragEvent, to: string) => {
    setDropping(false)
    const from = e.dataTransfer.getData('text/underpine')
    if (from) {
      if (parentOf(from) !== to && from !== to) void store.move(from, join(to, nameOf(from)))
    } else if (e.dataTransfer.files.length) void upload([...e.dataTransfer.files], to)
  }

  return (
    <section className={`block files ${dropping ? 'dropping' : ''}`} onDragOver={e => { e.preventDefault(); if (e.dataTransfer.types.includes('Files')) setDropping(true) }} onDragLeave={() => setDropping(false)} onDrop={e => { e.preventDefault(); drop(e, '') }}>
      <header>
        <h2>Files</h2>
        <button className="icon" aria-label="New file" title="New file" onClick={() => create('file')}><FilePlus size={16} /></button>
        <button className="icon" aria-label="New folder" title="New folder" onClick={() => create('folder')}><FolderPlus size={16} /></button>
        <button className="icon" aria-label="Add files from your computer" title="Add files" onClick={() => picker.current!.click()}><Upload size={16} /></button>
        <input ref={picker} type="file" multiple hidden onChange={e => { void upload([...e.target.files!], folder); e.target.value = '' }} />
      </header>
      <ul className="scroll">{branch('', 0)}</ul>
      {active && <div className="actions">
        <button className="link" onClick={() => rename(active)}>Rename</button>
        <button className="link" onClick={() => remove(active)}>Delete</button>
        {/\.(tex|ltx)$/i.test(active) && active !== store.config.mainFile && <button className="link" onClick={() => void store.setConfig({ mainFile: active })}>Set as main</button>}
      </div>}
      {question && <Ask question={question} onClose={() => setQuestion(null)} />}
    </section>
  )
}

export function Outline({ store }: { store: ProjectStore }) {
  const items = store.outline
  const top = Math.min(...items.map(h => h.level))
  const { line } = useStore(store.cursor)
  const here = items.findLastIndex(h => h.path === store.current && h.line <= line)
  return (
    <section className="block outline">
      <header><h2>Outline</h2></header>
      {items.length ? <ul className="scroll">{items.map((h, i) => (
        <li key={i}><button className={`tree ${i === here ? 'active' : ''}`} style={{ paddingLeft: 12 + (h.level - top) * 14 }} onClick={() => store.open(h.path, h.line)}><span className="name">{h.title}</span></button></li>
      ))}</ul> : <p className="note pad">Sections appear here as you add them.</p>}
    </section>
  )
}
