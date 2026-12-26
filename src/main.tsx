import '@fontsource-variable/geist'
import '@fontsource-variable/geist-mono'
import '@fontsource-variable/jetbrains-mono'
import { X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { Status } from '../shared/types.ts'
import { api } from './api.ts'
import { Home } from './Home.tsx'
import { usePass } from './key.ts'
import { notices, settings, useStore } from './store.ts'
import './style.css'
import { Tour, tour } from './Tour.tsx'
import { Workspace } from './Workspace.tsx'

const systemDark = matchMedia('(prefers-color-scheme: dark)')
const projectInUrl = () => { try { return decodeURIComponent(location.hash.replace(/^#\/?/, '')) } catch { return '' } }

function App({ status }: { status: Status }) {
  const { value: prefs } = useStore(settings)
  const { list } = useStore(notices)
  const { step } = useStore(tour)
  const [name, setName] = useState(projectInUrl)
  const [system, setSystem] = useState(systemDark.matches)
  useEffect(() => {
    const go = () => setName(projectInUrl())
    const scheme = () => setSystem(systemDark.matches)
    window.addEventListener('hashchange', go)
    systemDark.addEventListener('change', scheme)
    return () => { window.removeEventListener('hashchange', go); systemDark.removeEventListener('change', scheme) }
  }, [])
  const tray = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // Showing it again puts it above any dialog that opened in the meantime.
    tray.current!.hidePopover()
    if (list.length) tray.current!.showPopover()
  }, [list])
  const dark = prefs.appearance === 'dark' || (prefs.appearance === 'system' && system)
  useEffect(() => {
    const { dataset, style } = document.documentElement
    dataset.theme = dark ? 'dark' : 'light'
    dataset.scheme = prefs.scheme
    style.setProperty('--code-font', prefs.fontFamily === 'monospace' ? 'monospace' : `"${prefs.fontFamily}", monospace`)
    style.setProperty('--code-size', `${prefs.fontSize}px`)
    style.setProperty('--code-leading', String(prefs.lineHeight))
  }, [dark, prefs])
  return <>
    {name ? <Workspace key={name} name={name} status={status} dark={dark} /> : <Home status={status} />}
    {step && <Tour step={step} status={status} />}
    <div className="notices" ref={tray} popover="manual" aria-live="polite">{list.map(n => <div key={n.id} className={n.error ? 'notice error' : 'notice'}><span>{n.text}</span><button className="icon" aria-label="Dismiss" onClick={() => notices.close(n.id)}><X size={14} /></button></div>)}</div>
  </>
}

const root = createRoot(document.getElementById('root')!)
usePass().then(() => Promise.all([api.status(), settings.load()])).then(
  ([status]) => root.render(<App status={status} />),
  e => root.render(<div className="home"><main><section><h2>Underpine could not start</h2><p>{e.message}</p></section></main></div>),
)
