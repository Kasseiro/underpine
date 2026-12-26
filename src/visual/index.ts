import { Prec, type Extension } from '@codemirror/state'
import { EditorView, keymap, ViewPlugin, type KeyBinding } from '@codemirror/view'
import '@fontsource-variable/geist/wght-italic.css'
import 'katex/dist/katex.min.css'
import type { ProjectStore } from '../store.ts'
import { addLink, backspace, deleteForward, enter, inlineMath, isText, lineBreak, toggleList, toggleStyle, type Command } from './commands.ts'
import { contextOf } from './context.ts'
import { mend } from './mend.ts'
import { drawing, hold, setContext, visualField } from './field.ts'
import { noteState } from './Toolbar.tsx'
import './visual.css'
export { Toolbar } from './Toolbar.tsx'
export { startOf } from './commands.ts'

/** Leaves the key alone when the command does not apply. */
const run = (command: Command) => (view: EditorView): boolean => {
  const change = command(view.state)
  if (change) view.dispatch(change)
  return !!change
}
const always = (command: Command) => (view: EditorView) => { run(command)(view); return true }

const keys: KeyBinding[] = [
  { key: 'Mod-b', run: always(toggleStyle('bold')) },
  { key: 'Mod-i', run: always(toggleStyle('italic')) },
  { key: 'Mod-k', run: always(addLink) },
  { key: 'Mod-Shift-7', run: always(toggleList('enumerate')) },
  { key: 'Mod-Shift-8', run: always(toggleList('itemize')) },
  { key: 'Mod-Alt-m', run: always(inlineMath) },
  { key: 'Enter', run: run(enter), shift: run(lineBreak) },
  { key: 'Backspace', run: run(backspace) },
  { key: 'Delete', run: run(deleteForward) },
  // Indentation does not show in text, so it would only pile up out of sight.
  { key: 'Tab', run: view => isText(view.state), shift: view => isText(view.state) },
]

/** Keeps the text still while the mouse is down, and for as long as a double click may follow. */
const mouse = ViewPlugin.fromClass(class {
  timer?: ReturnType<typeof setTimeout>
  view: EditorView
  constructor(view: EditorView) { this.view = view }
  set(held: boolean) {
    clearTimeout(this.timer)
    if (this.view.state.field(visualField).held !== held) this.view.dispatch({ effects: hold.of(held) })
  }
  up = () => { clearTimeout(this.timer); this.timer = setTimeout(() => this.set(false), 250) }
  destroy() {
    clearTimeout(this.timer)
    window.removeEventListener('mouseup', this.up)
    window.removeEventListener('dragend', this.up)
  }
}, {
  eventHandlers: {
    mousedown(e) {
      const url = (e.target as HTMLElement).closest<HTMLElement>('[data-url]')?.dataset.url
      if (url && (e.ctrlKey || e.metaKey)) {
        if (/^https?:\/\//i.test(url)) window.open(url, '_blank', 'noopener,noreferrer')
        e.preventDefault()
        return true
      }
      if (e.button !== 0) return false
      this.set(true)
      window.addEventListener('mouseup', this.up, { once: true })
      window.addEventListener('dragend', this.up, { once: true })
      return false
    },
    keydown() { this.set(false); return false },
  },
})

/** Passes on changes elsewhere in the project, such as new references and renamed headings. */
const follow = (store: ProjectStore, current: ReturnType<typeof contextOf>) => ViewPlugin.define(view => {
  let timer: ReturnType<typeof setTimeout> | undefined
  const refresh = () => {
    const context = current()
    if (context !== view.state.field(visualField).context) view.dispatch({ effects: setContext.of(context) })
  }
  const soon = () => { clearTimeout(timer); timer = setTimeout(refresh, 400) }
  // A file shown again may have missed something.
  timer = setTimeout(refresh, 0)
  const stop = store.subscribe(soon)
  return { destroy() { clearTimeout(timer); stop() } }
})

export function visual(store: ProjectStore): Extension {
  const current = contextOf(store)
  return [
    drawing(current()),
    mend,
    keymap.of(keys),
    Prec.highest(mouse),
    follow(store, current),
    EditorView.updateListener.of(u => {
      if (u.docChanged || u.selectionSet || u.startState.field(visualField, false) !== u.state.field(visualField)) noteState(u.state)
    }),
    EditorView.contentAttributes.of({ 'aria-label': 'Visual editor' }),
  ]
}
