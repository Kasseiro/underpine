import { useState } from 'react'
import type { Issue } from '../shared/types.ts'
import type { ProjectStore } from './store.ts'

const groups: [Issue['level'], string][] = [['error', 'Errors'], ['warning', 'Warnings'], ['layout', 'Layout']]

export function Problems({ store }: { store: ProjectStore }) {
  const [log, setLog] = useState(false)
  const result = store.result
  if (!result) return <div className="problems"><p className="note">Compile to see errors and warnings.</p></div>
  return (
    <div className="problems">
      <div className="problems-head">
        <span className="note">Took {result.seconds.toFixed(1)} s</span>
        <button className="link" onClick={() => setLog(!log)}>{log ? 'Show problems' : 'Show full log'}</button>
      </div>
      {log ? <pre className="log" tabIndex={0}>{result.log}</pre> : groups.map(([level, title]) => {
        const issues = result.issues.filter(i => i.level === level)
        if (!issues.length) return null
        return (
          <section key={level}>
            <h3>{title} <span className="note">{issues.length}</span></h3>
            <ul>
              {issues.map((issue, i) => {
                const body = <>
                  <span className={level === 'error' ? 'bad' : ''}>{issue.message}</span>
                  {issue.file && <span className="note">{issue.file}{issue.line ? `, line ${issue.line}` : ''}</span>}
                </>
                return <li key={i}>{issue.file && store.sources.has(issue.file)
                  ? <button className="row" onClick={() => store.open(issue.file!, issue.line)}>{body}</button>
                  : <div className="row">{body}</div>}</li>
              })}
            </ul>
          </section>
        )
      })}
      {!log && !result.issues.length && <p className="note">No errors or warnings.</p>}
    </div>
  )
}
