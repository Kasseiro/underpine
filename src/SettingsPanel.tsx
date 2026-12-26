import { useState } from 'react'
import type { Engine, Settings } from '../shared/types.ts'
import { ClaudeCode } from './ClaudeCode.tsx'
import { Dialog } from './Dialog.tsx'
import { Observable, settings, useStore, type ProjectStore } from './store.ts'
import { tour } from './Tour.tsx'

const fonts: [string, string][] = [['JetBrains Mono Variable', 'JetBrains Mono'], ['Geist Mono Variable', 'Geist Mono'], ['monospace', 'System monospace'], ['Geist Variable', 'Geist (proportional)']]

function Choice<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return <label className="setting"><span>{label}</span><select value={value} onChange={e => onChange(options.find(([v]) => String(v) === e.target.value)![0])}>{options.map(([v, name]) => <option key={v} value={v}>{name}</option>)}</select></label>
}
function Toggle({ label, note, value, onChange }: { label: string; note?: string; value: boolean; onChange: (v: boolean) => void }) {
  return <label className="setting"><span>{label}{note && <small>{note}</small>}</span><input type="checkbox" role="switch" checked={value} onChange={e => onChange(e.target.checked)} /></label>
}

const none = new Observable()

export function SettingsPanel({ store, onClose }: { store?: ProjectStore; onClose: () => void }) {
  useStore<Observable>(store ?? none)
  const { value: s } = useStore(settings)
  const [trigger, setTrigger] = useState('')
  const set = (change: Partial<Settings>) => settings.set(change)
  const flag = (key: 'lineNumbers' | 'wrap' | 'spellcheck' | 'closeBrackets' | 'autoCompile', label: string) => <Toggle label={label} value={s[key]} onChange={v => set({ [key]: v })} />
  const custom = fonts.some(([f]) => f === s.fontFamily) ? [] : [[s.fontFamily, s.fontFamily] as [string, string]]

  return (
    <Dialog title="Settings" onClose={onClose} wide>
      <div className="settings">
        {store && <section>
          <h3>This project</h3>
          <Choice<Engine> label="Compiler" value={store.config.engine} options={[['pdflatex', 'pdfLaTeX'], ['xelatex', 'XeLaTeX'], ['lualatex', 'LuaLaTeX']]} onChange={engine => void store.setConfig({ engine })} />
          <Choice label="Main file" value={store.config.mainFile} options={[...new Set([store.config.mainFile, ...store.files.filter(f => /\.(tex|ltx)$/i.test(f.path)).map(f => f.path)])].map(p => [p, p || 'None'])} onChange={mainFile => void store.setConfig({ mainFile })} />
          <Toggle label="Let this project run programs" note="Needed by packages such as minted, and by a project's own latexmkrc. The project can then do anything you can on this computer, so turn it on only if you trust every file in it." value={store.trusted} onChange={on => void store.setTrusted(on)} />
        </section>}
        <section>
          <h3>Appearance</h3>
          <Choice label="Theme" value={s.appearance} options={[['system', 'Match the system'], ['light', 'Light'], ['dark', 'Dark']]} onChange={appearance => set({ appearance })} />
          <Choice label="Editor colours" value={s.scheme} options={[['pine', 'Pine'], ['ink', 'Ink'], ['solarized', 'Solarized']]} onChange={scheme => set({ scheme })} />
        </section>
        <section>
          <h3>Editor</h3>
          <Choice label="Font" value={s.fontFamily} options={[...fonts, ...custom]} onChange={fontFamily => set({ fontFamily })} />
          <label className="setting"><span>Another installed font</span><input placeholder="Fira Code" spellCheck={false} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} onBlur={e => { const v = e.target.value.replace(/["';{}]/g, '').trim(); if (v) set({ fontFamily: v }); e.target.value = '' }} /></label>
          <Choice label="Font size" value={s.fontSize} options={[11, 12, 13, 14, 15, 16, 18, 20, 24].map(n => [n, `${n} px`])} onChange={fontSize => set({ fontSize })} />
          <Choice label="Line spacing" value={s.lineHeight} options={[[1.4, 'Tight'], [1.6, 'Normal'], [1.9, 'Loose']]} onChange={lineHeight => set({ lineHeight })} />
          <Choice label="Keyboard" value={s.keymap} options={[['default', 'Standard'], ['vim', 'Vim'], ['emacs', 'Emacs']]} onChange={keymap => set({ keymap })} />
          {flag('lineNumbers', 'Line numbers')}
          {flag('wrap', 'Wrap long lines')}
          {flag('closeBrackets', 'Close brackets automatically')}
          {flag('spellcheck', 'Check spelling with the browser')}
          {flag('autoCompile', 'Compile after every change')}
        </section>
        <section>
          <h3>Snippets</h3>
          <p className="note">Type the shortcut and press Tab. Write {'${name}'} for each place to fill in.</p>
          {s.snippets.map((snippet, i) => (
            <div className="snippet" key={snippet.trigger}>
              <strong>{snippet.trigger}</strong>
              <textarea aria-label={`Text for ${snippet.trigger}`} rows={Math.min(7, snippet.body.split('\n').length)} spellCheck={false} value={snippet.body} onChange={e => set({ snippets: s.snippets.map((x, n) => (n === i ? { ...x, body: e.target.value } : x)) })} />
              <button className="link" onClick={() => set({ snippets: s.snippets.filter((_, n) => n !== i) })}>Remove</button>
            </div>
          ))}
          <form className="inline" onSubmit={e => {
            e.preventDefault()
            set({ snippets: [...s.snippets, { trigger, body: '' }] }); setTrigger('')
          }}>
            <input aria-label="Shortcut for a new snippet" placeholder="New shortcut" value={trigger} spellCheck={false} onChange={e => setTrigger(e.target.value)} />
            <button className="button" disabled={!/^[a-zA-Z][\w-]*$/.test(trigger) || s.snippets.some(x => x.trigger === trigger)}>Add snippet</button>
          </form>
          {s.snippets.some(x => x.trigger === trigger) && <p role="alert" className="bad">There is already a snippet called {trigger}.</p>}
        </section>
        <ClaudeCode />
        <section>
          <h3>Help</h3>
          <div className="setting"><span>Tour of the app<small>Shows what is where. Your files and layout stay as they are.</small></span><button className="button" onClick={() => { onClose(); tour.start() }}>Take the tour</button></div>
        </section>
      </div>
    </Dialog>
  )
}
