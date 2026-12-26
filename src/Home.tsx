import { Power, Settings as Gear } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { ProjectInfo, Status } from '../shared/types.ts'
import { api } from './api.ts'
import { ClaudeCode } from './ClaudeCode.tsx'
import { Logo } from './Logo.tsx'
import { SettingsPanel } from './SettingsPanel.tsx'
import { tour } from './Tour.tsx'

export const openProject = (name: string) => { location.hash = `/${encodeURIComponent(name)}` }

function when(time: number) {
  const days = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(time).setHours(0, 0, 0, 0)) / 86_400_000)
  if (days <= 0) return `Today, ${new Date(time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
  if (days === 1) return 'Yesterday'
  return new Date(time).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })
}

export const onWindows = navigator.platform.startsWith('Win')

export function SetupNotice({ status }: { status: Status }) {
  const { tools } = status
  if (tools.latexmk && tools.pdflatex) {
    return status.sandbox ? null : <div className="banner" role="status"><p>Documents compile without a sandbox, which lets them read any file you can. Only open projects from people you trust. On Linux, installing the <strong>bubblewrap</strong> package turns the sandbox on.</p></div>
  }
  return (
    <div className="banner" role="status">
      {onWindows ? <p>You can write now, but making PDFs needs TeX Live, which was not found. Install it from <a href="https://tug.org/texlive/windows.html" target="_blank" rel="noreferrer">tug.org/texlive</a>, and then reload this page.</p> : <>
      <p>You can write now, but making PDFs needs TeX Live, which is not installed. On Ubuntu or Debian, run this and then reload the page:</p>
      <code>sudo apt install texlive-latex-extra texlive-science texlive-publishers texlive-bibtex-extra texlive-xetex texlive-luatex latexmk biber bubblewrap</code></>}
    </div>
  )
}

export function Home({ status }: { status: Status }) {
  const [projects, setProjects] = useState<ProjectInfo[] | null>(null)
  const [name, setName] = useState('')
  const [template, setTemplate] = useState((status.templates.find(t => t.name === 'Article') ?? status.templates[0]).name)
  const [error, setError] = useState('')
  const [showSettings, setShowSettings] = useState(false)
  const [hasQuit, setHasQuit] = useState(false)
  useEffect(() => { document.title = 'Underpine'; api.projects().then(setProjects, e => setError(e.message)) }, [])
  useEffect(() => tour.arrive('home'), [])

  if (hasQuit) return <div className="home"><main><section><h2>Underpine has quit</h2><p>Your work is saved. You can close this tab.</p></section></main></div>

  return (
    <div className="home">
      <header><h1><Logo height={34} /> Underpine</h1><span className="space" /><button className="button quiet" onClick={() => tour.start()}>Take the tour</button><ClaudeCode status={status} /><button className="icon" aria-label="Settings" title="Settings" onClick={() => setShowSettings(true)}><Gear size={16} /></button><button className="icon" aria-label="Quit Underpine" title="Quit Underpine" onClick={() => api.quit().then(() => setHasQuit(true), e => setError(e.message))}><Power size={16} /></button></header>
      <SetupNotice status={status} />
      <main>
        <section>
          <h2>Projects</h2>
          {projects && (projects.length
            ? <ul className="projects">{projects.map(p => <li key={p.name}><a href={`#/${encodeURIComponent(p.name)}`}><span className="name">{p.name}</span><span className="note">{when(p.modified)}</span></a></li>)}</ul>
            : <p className="note">No projects yet. Create one to start writing.</p>)}
          <p className="note">Projects are folders in {status.projectsFolder}. To open existing work, copy its folder there.</p>
          {status.version && <p className="note">Underpine {status.version}</p>}
        </section>
        <form className="create" onSubmit={async e => {
          e.preventDefault()
          setError('')
          try { openProject((await api.createProject(name.trim(), template)).name) } catch (e) { setError((e as Error).message) }
        }}>
          <h2>New project</h2>
          <label className="field"><span>Name</span><input value={name} onChange={e => setName(e.target.value)} spellCheck={false} /></label>
          <fieldset className="templates">
            <legend>Template</legend>
            <div className="choices">
              {status.templates.map(t => (
                <label key={t.name}>
                  <input type="radio" name="template" checked={t.name === template} onChange={() => setTemplate(t.name)} />
                  <span>{t.name}<span className="note">{t.description ?? 'Your own template'}</span></span>
                </label>
              ))}
            </div>
            {status.templates.find(t => t.name === template)?.description && <img src={`/templates/${encodeURIComponent(template)}.jpg`} alt={`First page of the template ${template}`} />}
          </fieldset>
          <p role="alert" className="bad">{error}</p>
          <button className="button primary" disabled={!name.trim()}>Create project</button>
        </form>
      </main>
      {showSettings && <SettingsPanel onClose={() => setShowSettings(false)} />}
    </div>
  )
}
