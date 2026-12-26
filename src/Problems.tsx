import { useEffect, useState } from 'react'
import type { Issue } from '../shared/types.ts'
import type { ProjectStore } from './store.ts'
import type { explain as Explain } from '../shared/guide/errors.ts'

const groups: [Issue['level'], string][] = [['error', 'Errors'], ['warning', 'Warnings'], ['layout', 'Layout']]

export function Problems({ store }: { store: ProjectStore }) {
  const [log, setLog] = useState(false)
  const [explain, setExplain] = useState<{ page: typeof Explain }>()
  // Loaded only here, since it is needed only when something is wrong.
  useEffect(() => { void import('../shared/guide/errors.ts').then(m => setExplain({ page: m.explain }), () => {}) }, [])
  const result = store.result
  if (!result) return <div className="problems"><p className="note">Compile to see errors and warnings.</p></div>
  return (
    <div className="problems">
      <div className="problems-head">
        <span className="note">{result.seconds > 0 && `Took ${result.seconds.toFixed(1)} s`}</span>
        <button className="link" onClick={() => setLog(!log)}>{log ? 'Show problems' : 'Show full log'}</button>
      </div>
      {log ? <pre className="log" tabIndex={0}>{result.log}</pre> : groups.map(([level, title]) => {
        const issues = result.issues.filter(i => i.level === level)
        if (!issues.length) return null
        // Once for each kind of problem is enough.
        const explained = new Set<string>()
        return (
          <section key={level}>
            <h3>{title} <span className="note">{issues.length}</span></h3>
            <ul>
              {issues.map((issue, i) => {
                const body = <>
                  <span className={level === 'error' ? 'bad' : ''}>{issue.message}</span>
                  {issue.file && <span className="note">{issue.file}{issue.line ? `, line ${issue.line}` : ''}</span>}
                </>
                const page = explain?.page(issue.message)?.id
                const first = page && !explained.has(page)
                if (first) explained.add(page)
                return <li key={i} className={first ? 'reference' : undefined}>{issue.file && store.sources.has(issue.file)
                  ? <button className="row" onClick={() => store.open(issue.file!, issue.line)}>{body}</button>
                  : <div className="row">{body}</div>}{first && <button className="link" onClick={() => store.showGuide(page)}>What does this mean?</button>}</li>
              })}
            </ul>
          </section>
        )
      })}
      {!log && !result.issues.length && <p className="note">No errors or warnings.</p>}
    </div>
  )
}
