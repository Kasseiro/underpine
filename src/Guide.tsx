import { ArrowLeft, ChevronRight } from 'lucide-react'
import { memo, useDeferredValue, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { byId, entries, topicOf, topics, type Entry, type Topic } from '../shared/guide/index.ts'
import { search } from '../shared/guide/search.ts'
import { addToPreamble, fitExample, loadedPackages, planFor, whyNot } from '../shared/preamble.ts'
import { notices, report, useStore, type ProjectStore } from './store.ts'

const pageSize = 60
/** `trail` holds the pages to go back to, ending with the open one. */
interface Place { query: string; topic: string; trail: string[] }
/** Kept while other panels are open, so the reader comes back to the same page. */
let last: Place = { query: '', topic: '', trail: [] }
let seen = 0

/** Shows text between backticks as code. */
const withCode = (text: string): ReactNode[] => text.split('`').map((part, i) => (i % 2 ? <code key={i}>{part}</code> : part))
const listed = (names: string[]) => new Intl.ListFormat('en', { type: 'conjunction' }).format(names)

/** Lets the arrow keys move between the buttons of a list or a grid. */
function moveFocus(e: KeyboardEvent<HTMLElement>) {
  if (!['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key) || e.altKey || e.ctrlKey || e.metaKey) return
  const all = [...e.currentTarget.querySelectorAll<HTMLElement>('button')]
  const from = all.indexOf(e.target as HTMLElement)
  if (from < 0) return
  const box = all[from].getBoundingClientRect()
  const sideways = (n: number) => all[from + n]
  const vertical = (down: boolean) => {
    const near = (b: HTMLElement) => Math.abs(b.getBoundingClientRect().left - box.left)
    const beyond = all.filter(b => { const { top } = b.getBoundingClientRect(); return down ? top > box.top + 1 : top < box.top - 1 })
    const row = (down ? beyond[0] : beyond.at(-1))?.getBoundingClientRect().top
    return beyond.filter(b => Math.abs(b.getBoundingClientRect().top - row!) < 2).sort((a, b) => near(a) - near(b))[0]
  }
  const to = { ArrowLeft: () => sideways(-1), ArrowRight: () => sideways(1), ArrowUp: () => vertical(false), ArrowDown: () => vertical(true), Home: () => all[0], End: () => all.at(-1) }[e.key]!()
  e.preventDefault()
  to?.focus()
}

const Row = ({ entry, topic, onOpen }: { entry: Entry; topic?: string; onOpen: (id: string) => void }) => (
  <li><button className="row" onClick={() => onOpen(entry.id)}>
    <strong>{entry.symbol && <span className="glyph">{entry.symbol}</span>}{entry.title}</strong>
    {entry.names && <code className="name">{entry.names}</code>}
    {topic && <span className="note">{topic}</span>}
  </button></li>
)

const List = memo(function List({ list, showTopic, onOpen }: { list: readonly Entry[]; showTopic: boolean; onOpen: (id: string) => void }) {
  const [limit, setLimit] = useState(pageSize)
  useEffect(() => setLimit(pageSize), [list])
  const shown = list.slice(0, limit)
  return <>
    {[...Map.groupBy(shown, e => (showTopic ? undefined : e.group))].map(([group, some]) => <section key={group ?? ''} className="group">
      {group && <h3>{group}</h3>}
      <ul>{some.map(e => <Row key={e.id} entry={e} topic={showTopic ? topicOf.get(e.id)!.title : undefined} onOpen={onOpen} />)}</ul>
    </section>)}
    {list.length > limit && <p className="pad"><button className="link" onClick={() => setLimit(limit + pageSize)}>Show more ({list.length - limit} left)</button></p>}
  </>
})

const Symbols = memo(function Symbols({ topic, chosen, onOpen }: { topic: Topic; chosen?: string; onOpen: (id: string) => void }) {
  return [...Map.groupBy(topic.entries, e => e.group)].map(([group, some]) => <section key={group} className="group">
    <h3>{group}</h3>
    <div className="glyphs" role="group" aria-label={group} onKeyDown={moveFocus}>
      {some.map((e, i) => <button key={e.id} title={`${e.title}  ${e.code}`} aria-label={`${e.title}, ${e.code}`} aria-pressed={chosen === e.id}
        tabIndex={(some.some(x => x.id === chosen) ? chosen === e.id : i === 0) ? 0 : -1} onClick={() => onOpen(e.id)}>{e.symbol}</button>)}
    </div>
  </section>)
})

export function Guide({ store }: { store: ProjectStore }) {
  const [place, setPlace] = useState(last)
  const { query, topic: topicId, trail } = place
  const body = useRef<HTMLDivElement>(null)
  const scrolls = useRef<number[]>([])
  const go = (change: Partial<Place>) => setPlace(old => (last = { ...old, ...change }))
  const wanted = useDeferredValue(query)
  const results = useMemo(() => search(entries, wanted), [wanted])

  const topic = topics.find(t => t.id === topicId)
  const grid = topic?.id === 'symbols' && !query.trim()
  const chosen = byId.get(trail.at(-1) ?? '')
  // A symbol is shown below its table, so that several can be looked at in turn.
  const below = grid && trail.length === 1 && chosen?.symbol
  const page = below ? undefined : chosen
  const { open } = useRef({ open: (id: string) => {
    if (body.current) scrolls.current.push(body.current.scrollTop)
    setPlace(old => (last = { ...old, trail: old.topic === 'symbols' && !old.query.trim() && byId.get(id)?.symbol && old.trail.length < 2 ? [id] : [...old.trail, id] }))
  } }).current

  const asked = store.guidePage
  useEffect(() => { if (asked && asked.n !== seen) { seen = asked.n; go({ query: '', topic: '', trail: [asked.id] }) } }, [asked])
  // Going back returns to the same spot in the list; a new page or list starts at the top.
  const depth = useRef(trail.length)
  useEffect(() => {
    if (below) return
    const back = trail.length < depth.current
    depth.current = trail.length
    if (body.current) body.current.scrollTop = (back && scrolls.current.pop()) || 0
  }, [trail.length, topicId, wanted])

  const back = page ? { label: trail.length > 1 ? byId.get(trail.at(-2)!)!.title : query.trim() ? 'Results' : topic?.title ?? 'All topics', run: () => go({ trail: trail.slice(0, -1) }) }
    : topic && !query.trim() ? { label: 'All topics', run: () => go({ topic: '', trail: [] }) } : null

  return (
    <section className="block fill guide">
      <header><h2>LaTeX guide</h2></header>
      <div className="form">
        <input type="search" aria-label="Search the guide" placeholder="Search, for example bold or \neq" value={query} spellCheck={false} onChange={e => go({ query: e.target.value, trail: [] })}
          onKeyDown={e => {
            if (e.key === 'Enter' && query.trim() && !page) { const [best] = search(entries, query); if (best) open(best.id) }
            if (e.key === 'ArrowDown') { e.preventDefault(); body.current?.querySelector('button')?.focus() }
          }} />
      </div>
      {back && <button className="back" onClick={back.run}><ArrowLeft size={14} /><span className="name">{back.label}</span></button>}
      <div className="scroll" ref={body} onKeyDown={page || grid ? undefined : moveFocus}>
        {page ? <Page key={page.id} entry={page} store={store} onOpen={open} moveHere />
          : query.trim() ? <>
            <p className="note pad" role="status">{results.length ? `${results.length} ${results.length === 1 ? 'page' : 'pages'}` : 'Nothing found. Try another word, or the name of a command.'}</p>
            <List list={results} showTopic onOpen={open} />
          </>
          : grid ? <Symbols topic={topic} chosen={chosen?.id} onOpen={open} />
          : topic ? <List list={topic.entries} showTopic={false} onOpen={open} />
          : <ul>{topics.map(t => <li key={t.id}><button className="tree topic" onClick={() => go({ topic: t.id, trail: [] })}><span className="name">{t.title}</span><span className="note">{t.entries.length}</span><ChevronRight size={14} /></button></li>)}</ul>}
      </div>
      {below && <div className="below"><Page key={chosen!.id} entry={chosen!} store={store} onOpen={open} /></div>}
    </section>
  )
}

function Page({ entry, store, onOpen, moveHere }: { entry: Entry; store: ProjectStore; onOpen: (id: string) => void; moveHere?: boolean }) {
  useStore(store)
  const title = useRef<HTMLHeadingElement>(null)
  const [done, setDone] = useState<{ text: string; undo?: { path: string; before: string; after: string } } | null>(null)
  useEffect(() => { if (moveHere) title.current!.focus({ preventScroll: true }) }, [])

  const main = store.config.mainFile
  const mainText = store.content(main)
  // Typing changes the store often, but seldom the part that loads packages.
  const project = useMemo(() => loadedPackages(new Map([...store.sources].map(([path, s]) => [path, s.content])), main), [store.packageSources])
  const plan = planFor(entry, project)
  const wrongEngine = entry.engine && store.config.engine === 'pdflatex'
  const wrongClass = entry.classes && project.documentClass && !entry.classes.includes(project.documentClass)
  const missing = [...plan.loads, ...(plan.lines ? [plan.lines] : [])]
  const possible = missing.length > 0 && !plan.clash && !wrongEngine && !wrongClass && mainText !== undefined && !store.conflicts.has(main)
  const added = useMemo(() => (possible ? addToPreamble(mainText, plan.loads, plan.lines) : null), [possible, mainText, missing.join('\n')])
  const inPreamble = entry.place === 'preamble'
  const needs = (entry.needs ?? []).length > 0 || !!entry.preamble

  const copy = () => navigator.clipboard.writeText(entry.code!).then(() => setDone({ text: 'Copied.' }), () => report('The browser did not allow copying. Select the example and copy it yourself.'))
  const insert = () => {
    let reason: string | undefined
    const put = store.insertAtCursor?.((text, at) => { reason = whyNot(entry, store.current, text, at); return reason ? null : fitExample(entry, text, at) })
    if (!put) notices.show(reason ?? 'Open a file in the source editor first.')
  }
  const add = () => {
    if (!added) return
    store.edit(main, added)
    setDone({ text: `Added to ${main}.`, undo: { path: main, before: mainText!, after: added } })
    // The button goes away, and the keyboard should not lose its place.
    title.current!.focus({ preventScroll: true })
  }
  const undo = () => {
    const { path, before, after } = done!.undo!
    const same = store.content(path) === after
    if (same) store.edit(path, before)
    setDone({ text: same ? 'Undone.' : `Not undone, because ${path} changed since. Use undo in the editor.` })
    title.current!.focus({ preventScroll: true })
  }

  return (
    <article className="guide-page">
      <h3 ref={title} tabIndex={-1}>{entry.symbol && <span className="glyph">{entry.symbol}</span>}{entry.title}</h3>
      {entry.text && entry.text.split('\n\n').map((p, i) => <p key={i}>{withCode(p)}</p>)}
      {entry.wrong && <><p className="note">Gives this message</p><pre tabIndex={0}>{entry.wrong}</pre></>}
      {entry.code && <>
        {entry.wrong && <p className="note">Works</p>}
        <pre tabIndex={0} aria-label="Example">{entry.code}</pre>
        <div className="inline">
          {inPreamble ? <button className="button primary" disabled={!added} onClick={add}>Add to preamble</button>
            : (!entry.place || entry.place === '.bib file') && <button className="button primary" onClick={insert}>Insert</button>}
          <button className="button" onClick={copy}>Copy</button>
          <span className="note" role="status">{done?.text} {done?.undo && <button className="link" onClick={undo}>Undo</button>}</span>
        </div>
      </>}
      {entry.place === 'whole file' && <p className="note">A complete document. Copy it into a file of its own.</p>}
      {wrongEngine && <p className="note">Needs XeLaTeX or LuaLaTeX. This project uses pdfLaTeX, which you can change in Settings.</p>}
      {wrongClass && <p className="note">Works with the document class {new Intl.ListFormat('en', { type: 'disjunction' }).format(entry.classes!)}. This project uses {project.documentClass}.</p>}
      {plan.clash && <p className="note">Needs {plan.clash[0]}, which does not work together with {plan.clash[1]}. This project loads {plan.clash[1]}.</p>}
      {inPreamble && plan.already.map(name => {
        const at = project.packages.get(name)
        return <p key={name} className="note">This project already loads {name}{at ? <>. <button className="link" onClick={() => store.open(at.path, at.line)}>Show the line</button></> : ' by way of another package or its class.'}</p>
      })}
      {inPreamble && !missing.length && !plan.already.length && <p className="note">This project has this already.</p>}
      {needs && !plan.clash && !inPreamble && (!missing.length ? entry.needs && <p className="note">Needs {listed(entry.needs)}, which this project loads.</p> : <div className="needs">
        <p>{plan.packages.length ? <>Needs {listed(plan.packages)}, which {mainText === undefined ? 'the main file has to load' : `${main} does not load yet`}.</> : 'Needs this in the preamble:'}</p>
        <pre tabIndex={0} aria-label="Lines for the preamble">{missing.join('\n')}</pre>
        {added && <button className="button" onClick={add}>Add to preamble</button>}
      </div>)}
      {inPreamble && plan.packages.some(n => entry.needs?.includes(n)) && <p className="note">Also adds {listed(plan.packages.filter(n => entry.needs!.includes(n)))}.</p>}
      {missing.length > 0 && possible && !added && <p className="note">Add this yourself above \begin{'{document}'}: {main} has no clear place for it.</p>}
      {entry.see && <div className="see"><h4>See also</h4><ul>{entry.see.map(id => <li key={id}><button className="link" onClick={() => onOpen(id)}>{byId.get(id)!.title}</button></li>)}</ul></div>}
    </article>
  )
}
