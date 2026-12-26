import { X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'

export function Dialog({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => { const d = ref.current!; d.showModal(); return () => d.close() }, [])
  return (
    <dialog ref={ref} className={wide ? 'wide' : ''} aria-labelledby={id} onCancel={e => { e.preventDefault(); onClose() }}>
      <header><h2 id={id}>{title}</h2><button className="icon" aria-label="Close" onClick={onClose}><X size={16} /></button></header>
      {children}
    </dialog>
  )
}

export interface Question { title: string; label?: string; value?: string; action: string; text?: string; run: (value: string) => unknown }

/** Asks for one value, or for a yes when there is no label. */
export function Ask({ question, onClose }: { question: Question; onClose: () => void }) {
  const [value, setValue] = useState(question.value ?? '')
  return (
    <Dialog title={question.title} onClose={onClose}>
      <form onSubmit={e => { e.preventDefault(); onClose(); void question.run(value.trim()) }}>
        {question.text && <p>{question.text}</p>}
        {question.label && <label className="field"><span>{question.label}</span><input autoFocus value={value} onChange={e => setValue(e.target.value)} spellCheck={false} /></label>}
        <footer>
          <button type="button" className="button" onClick={onClose}>Cancel</button>
          <button className="button primary" disabled={!!question.label && !value.trim()}>{question.action}</button>
        </footer>
      </form>
    </Dialog>
  )
}
