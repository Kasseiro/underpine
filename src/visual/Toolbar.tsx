import { snippet, startCompletion } from '@codemirror/autocomplete'
import type { EditorState } from '@codemirror/state'
import type { EditorView } from '@codemirror/view'
import { Bold, Image, Italic, Link, List, ListOrdered, Quote, Sigma, SquareSigma, Table } from 'lucide-react'
import type { RefObject } from 'react'
import { notices, Observable, useStore, type ProjectStore } from '../store.ts'
import { blockPlace, framesOf, headingAt, inlineMath, isStyled, setHeading, toggleList, toggleStyle, type Command } from './commands.ts'
import { lists } from './scan.ts'

/** What applies at the cursor. Kept apart so that typing redraws the toolbar only when this changes. */
const here = Object.assign(new Observable(), { bold: false, italic: false, list: '', heading: '' })
export function noteState(state: EditorState) {
  const now = {
    bold: isStyled(state, 'bold'), italic: isStyled(state, 'italic'), heading: headingAt(state),
    list: framesOf(state, state.selection.main.head).findLast(f => lists.has(f.name))?.name ?? '',
  }
  if (now.bold === here.bold && now.italic === here.italic && now.list === here.list && now.heading === here.heading) return
  Object.assign(here, now)
  // Editor updates can happen while React is drawing.
  queueMicrotask(() => here.changed())
}

const loads = (store: ProjectStore, name: string) => [...store.sources].some(([path, { content }]) => /\.(tex|ltx|sty|cls)$/i.test(path) && new RegExp(`\\\\(usepackage|RequirePackage)\\s*(\\[[^\\]]*\\])?\\s*\\{[^}]*\\b${name}\\b`).test(content))
function needs(store: ProjectStore, name: string) {
  if (!loads(store, name) && !/\\documentclass[^{]*\{beamer\}/.test(store.content(store.config.mainFile) ?? '')) notices.show(`This needs \\usepackage{${name}} in the document setup.`)
}

/** Puts a snippet at the cursor or, for a block, on lines of its own. Tab goes from field to field. */
function insertBlock(view: EditorView, body: string) {
  const at = blockPlace(view.state)
  if (at) snippet(at.before + body + at.after)(view, null, at.from, at.from)
}
export function insertLink(view: EditorView) {
  const { from, to } = view.state.selection.main
  const text = view.state.sliceDoc(from, to)
  if (/\n[ \t]*\n/.test(text)) return
  const insert = `\\href{https://}{${text}}`
  view.dispatch({ changes: { from, to, insert }, selection: { anchor: from + '\\href{https://'.length }, userEvent: 'input' })
}
function insertCitation(view: EditorView, store: ProjectStore) {
  const command = loads(store, 'biblatex') ? 'autocite' : loads(store, 'natbib') ? 'citep' : 'cite'
  const { to } = view.state.selection.main
  view.dispatch({ changes: { from: to, insert: `\\${command}{}` }, selection: { anchor: to + command.length + 2 }, userEvent: 'input' })
  startCompletion(view)
}
const figure = '\\begin{figure}[htbp]\n  \\centering\n  \\includegraphics[width=0.8\\linewidth]{${}}\n  \\caption{${}}\n  \\label{fig:${}}\n\\end{figure}'
const table = (rules: [string, string, string]) => `\\begin{table}[htbp]\n  \\centering\n  \\caption{\${}}\n  \\label{tab:\${}}\n  \\begin{tabular}{lll}\n    \\${rules[0]}\n    \${One} & \${Two} & \${Three} \\\\\n    \\${rules[1]}\n    \${} & \${} & \${} \\\\\n    \${} & \${} & \${} \\\\\n    \\${rules[2]}\n  \\end{tabular}\n\\end{table}`

const levels: [string, string][] = [['', 'Text'], ['part', 'Part'], ['chapter', 'Chapter'], ['section', 'Section'], ['subsection', 'Subsection'], ['subsubsection', 'Subsubsection'], ['paragraph', 'Paragraph heading']]

export function Toolbar({ view, store }: { view: RefObject<EditorView | null>; store: ProjectStore }) {
  const { bold, italic, list, heading } = useStore(here)
  const act = (action: (v: EditorView) => void) => () => { const v = view.current; if (v) { action(v); v.focus() } }
  const command = (c: Command) => act(v => { const change = c(v.state); if (change) v.dispatch(change) })
  const button = (title: string, keys: string, Icon: typeof Bold, onClick: () => void, pressed?: boolean) =>
    <button className="icon" aria-label={title} title={keys ? `${title} (${keys})` : title} aria-pressed={pressed} onMouseDown={e => e.preventDefault()} onClick={onClick}><Icon size={16} /></button>
  return (
    <div className="vis-tools" role="toolbar" aria-label="Formatting">
      <select aria-label="Paragraph style" value={levels.some(([l]) => l === heading) ? heading : ''} onChange={e => command(setHeading(e.target.value))()}>{levels.map(([l, name]) => <option key={l} value={l}>{name}</option>)}</select>
      {button('Bold', 'Ctrl+B', Bold, command(toggleStyle('bold')), bold)}
      {button('Italic', 'Ctrl+I', Italic, command(toggleStyle('italic')), italic)}
      <i />
      {button('Bulleted list', 'Ctrl+Shift+8', List, command(toggleList('itemize')), list === 'itemize')}
      {button('Numbered list', 'Ctrl+Shift+7', ListOrdered, command(toggleList('enumerate')), list === 'enumerate')}
      <i />
      {button('Maths in the text', 'Ctrl+Alt+M', Sigma, command(inlineMath))}
      {button('Maths on its own line', '', SquareSigma, act(v => insertBlock(v, '\\[\n  ${}\n\\]')))}
      <i />
      {button('Link', 'Ctrl+K', Link, act(v => { insertLink(v); needs(store, 'hyperref') }))}
      {button('Citation', '', Quote, act(v => insertCitation(v, store)))}
      {button('Figure', '', Image, act(v => { insertBlock(v, figure); needs(store, 'graphicx'); startCompletion(v) }))}
      {button('Table', '', Table, act(v => insertBlock(v, table(loads(store, 'booktabs') ? ['toprule', 'midrule', 'bottomrule'] : ['hline', 'hline', 'hline']))))}
    </div>
  )
}
