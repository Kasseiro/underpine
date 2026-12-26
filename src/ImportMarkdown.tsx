import { useState } from 'react'
import { api } from './api.ts'
import { Dialog } from './Dialog.tsx'
import { asPng, needsConverting } from './pictures.ts'

async function packed(file: File) {
  const made = needsConverting(file.name) ? await asPng(file) : file
  const url = await new Promise<string>((done, fail) => {
    const reader = new FileReader()
    reader.onload = () => done(reader.result as string)
    reader.onerror = () => fail(new Error(`${file.name} could not be read.`))
    reader.readAsDataURL(made)
  })
  return { name: made.name, data: url.slice(url.indexOf(',') + 1) }
}

export function ImportMarkdown({ ready, onClose, onDone }: { ready: boolean; onClose: () => void; onDone: (name: string) => void }) {
  const [files, setFiles] = useState<File[]>([])
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (!ready) {
    return (
      <Dialog title="Import a Markdown file" onClose={onClose}>
        <p>This needs pandoc 3 or newer. Install it from <a href="https://pandoc.org/installing.html" target="_blank" rel="noreferrer">pandoc.org</a>, then reload the page.</p>
      </Dialog>
    )
  }
  return (
    <Dialog title="Import a Markdown file" onClose={onClose}>
      <form onSubmit={async e => {
        e.preventDefault()
        setError('')
        setBusy(true)
        try { onDone((await api.importMarkdown(name.trim(), await Promise.all(files.map(packed)))).name) } catch (e) { setError((e as Error).message); setBusy(false) }
      }}>
        <p>Choose the Markdown file together with its .bib files and pictures. Your files stay as they are: the text becomes LaTeX in a new project, and anything that could not be carried over is listed at the top of it.</p>
        <label className="field"><span>Files</span><input type="file" multiple accept=".md,.markdown,.bib,.png,.jpg,.jpeg,.pdf,.eps,.svg,.webp,.gif,.bmp,.avif" onChange={e => {
          const chosen = [...e.target.files ?? []]
          setFiles(chosen)
          setName(old => old || (chosen.find(f => /\.(md|markdown)$/i.test(f.name))?.name.replace(/\.\w+$/, '') ?? ''))
        }} /></label>
        <label className="field"><span>Project name</span><input value={name} onChange={e => setName(e.target.value)} spellCheck={false} /></label>
        <p role="alert" className="bad">{error}</p>
        <footer>
          <button type="button" className="button" onClick={onClose}>Cancel</button>
          <button className="button primary" disabled={busy || !name.trim() || !files.length}>{busy ? 'Importing…' : 'Import'}</button>
        </footer>
      </form>
    </Dialog>
  )
}
