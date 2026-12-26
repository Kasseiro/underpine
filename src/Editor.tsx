import { acceptCompletion, autocompletion, closeBrackets, closeBracketsKeymap, completionKeymap } from '@codemirror/autocomplete'
import { defaultKeymap, history, historyKeymap, indentWithTab, isolateHistory } from '@codemirror/commands'
import { bracketMatching, foldGutter, foldKeymap, foldService, HighlightStyle, indentOnInput, indentUnit, StreamLanguage, syntaxHighlighting } from '@codemirror/language'
import { stex } from '@codemirror/legacy-modes/mode/stex'
import { setDiagnostics } from '@codemirror/lint'
import { highlightSelectionMatches, search, searchKeymap } from '@codemirror/search'
import { Annotation, Compartment, EditorSelection, EditorState, Prec, type Extension } from '@codemirror/state'
import { drawSelection, dropCursor, EditorView, highlightActiveLine, highlightActiveLineGutter, highlightSpecialChars, keymap, lineNumbers, rectangularSelection } from '@codemirror/view'
import { tags as t } from '@lezer/highlight'
import { useEffect, useRef, useState } from 'react'
import type { Settings } from '../shared/types.ts'
import { enterAfterFullWord, expandSnippet, latexCompletions } from './latexCompletion.ts'
import { report, settings, useStore, type ProjectStore } from './store.ts'

const colours = HighlightStyle.define([
  { tag: [t.tagName, t.keyword, t.standard(t.name)], color: 'var(--code-command)' },
  { tag: [t.atom, t.string, t.special(t.string)], color: 'var(--code-name)' },
  { tag: [t.special(t.variableName), t.number], color: 'var(--code-math)' },
  { tag: t.comment, color: 'var(--code-comment)', fontStyle: 'italic' },
  { tag: [t.bracket, t.brace], color: 'var(--code-bracket)' },
  { tag: t.invalid, color: 'var(--negative)' },
])

export const isTeX = (path: string) => /\.(tex|ltx)$/i.test(path)

const levels = ['part', 'chapter', 'section', 'subsection', 'subsubsection']
const headingLevel = (text: string) => levels.indexOf(/^\s*\\(part|chapter|section|subsection|subsubsection)\b/.exec(text)?.[1] ?? '')

/** Folds sections and environments. */
const folding = foldService.of((state, from) => {
  const first = state.doc.lineAt(from)
  const level = headingLevel(first.text)
  const environment = /^\s*\\begin\{([^}]+)\}/.exec(first.text)?.[1]
  if (level < 0 && (!environment || environment === 'document')) return null
  let depth = 0
  for (let n = first.number; n <= state.doc.lines; n++) {
    const { text, from: start } = state.doc.line(n)
    if (environment) {
      depth += text.split(`\\begin{${environment}}`).length - text.split(`\\end{${environment}}`).length
      if (depth === 0) return n > first.number + 1 ? { from: first.to, to: start - 1 } : null
    } else if (n > first.number) {
      const next = headingLevel(text)
      if ((next >= 0 && next <= level) || /\\end\{document\}/.test(text)) return n > first.number + 1 ? { from: first.to, to: start - 1 } : null
    }
  }
  return level >= 0 && state.doc.lines > first.number ? { from: first.to, to: state.doc.length } : null
})

/** Marks changes that come from the store rather than from the user. */
const fromStore = Annotation.define<boolean>()

const wrapIn = (command: string) => (view: EditorView) => {
  view.dispatch(view.state.changeByRange(r => ({
    changes: [{ from: r.from, insert: `\\${command}{` }, { from: r.to, insert: '}' }],
    range: EditorSelection.range(r.from + command.length + 2, r.to + command.length + 2),
  })), { userEvent: 'input' })
  return true
}

const theme = EditorView.theme({
  '&': { height: '100%', backgroundColor: 'var(--code-bg)', color: 'var(--code-text)' },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { fontFamily: 'var(--code-font)', fontSize: 'var(--code-size)', lineHeight: 'var(--code-leading)' },
  '.cm-content': { padding: '12px 0 40vh', caretColor: 'var(--code-text)' },
  '.cm-line': { padding: '0 16px 0 8px' },
  '.cm-cursor': { borderLeftColor: 'var(--code-text)', borderLeftWidth: '2px' },
  '.cm-gutters': { backgroundColor: 'var(--code-bg)', color: 'var(--code-gutter)', border: 'none', paddingLeft: '8px' },
  '.cm-activeLine, .cm-activeLineGutter': { backgroundColor: 'var(--code-line)' },
  '.cm-activeLineGutter': { color: 'var(--code-text)' },
  '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground': { backgroundColor: 'var(--code-selection)' },
  '.cm-matchingBracket, &.cm-focused .cm-matchingBracket': { backgroundColor: 'var(--code-selection)', outline: 'none' },
  '.cm-selectionMatch': { backgroundColor: 'var(--code-match)' },
  '.cm-searchMatch': { backgroundColor: 'var(--code-match)', outline: '1px solid var(--control)' },
  '.cm-foldPlaceholder': { backgroundColor: 'var(--raised)', border: 'none', color: 'var(--muted)', padding: '0 6px' },
  '.cm-tooltip, .cm-panels': { backgroundColor: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--border)', fontFamily: 'var(--ui-font)' },
  '.cm-tooltip': { borderRadius: '6px', boxShadow: 'var(--float)' },
  '.cm-panels': { border: 'none', borderBottom: '1px solid var(--border)' },
  '.cm-panel.cm-search': { padding: '8px 12px', fontSize: '13px' },
  '.cm-panel.cm-search [name=close]': { color: 'var(--text)', fontSize: '18px', right: '8px', top: '4px' },
  '.cm-textfield': { backgroundColor: 'var(--surface)', border: '1px solid var(--control)', borderRadius: '6px', color: 'var(--text)', padding: '4px 8px' },
  '.cm-button': { backgroundImage: 'none', backgroundColor: 'var(--raised)', border: 'none', borderRadius: '6px', color: 'var(--text)', padding: '5px 10px' },
  '.cm-tooltip.cm-tooltip-autocomplete > ul': { fontFamily: 'var(--ui-font)', fontSize: '13px', maxHeight: '18em', maxWidth: 'min(520px, 90vw)' },
  '.cm-tooltip.cm-tooltip-autocomplete > ul > li': { padding: '4px 10px' },
  '.cm-tooltip-autocomplete ul li[aria-selected]': { backgroundColor: 'var(--raised)', color: 'var(--text)' },
  '.cm-completionDetail': { color: 'var(--muted)', fontStyle: 'normal', marginLeft: '12px' },
  '.cm-completionInfo': { padding: '8px 10px', maxWidth: '280px', fontSize: '13px', lineHeight: '1.4' },
  '.cm-diagnostic': { fontSize: '13px', padding: '6px 10px' },
})

async function keymapFor(mode: Settings['keymap'], actions: { save: () => void }): Promise<Extension> {
  if (mode === 'vim') {
    const { vim, Vim } = await import('@replit/codemirror-vim')
    Vim.defineEx('write', 'w', actions.save)
    return vim({ status: true })
  }
  if (mode === 'emacs') return (await import('@replit/codemirror-emacs')).emacs()
  return []
}

type VisualMode = typeof import('./visual/index.ts')

export function Editor({ store, dark, visual }: { store: ProjectStore; dark: boolean; visual: boolean }) {
  useStore(store)
  const { value: prefs } = useStore(settings)
  const host = useRef<HTMLDivElement>(null)
  const view = useRef<EditorView>(null)
  const states = useRef(new Map<string, { state: EditorState; scroll: number }>())
  const shown = useRef('')
  const jumped = useRef(0)
  const movesSeen = useRef(store.moves.length)
  const { keys, look, mode } = useRef({ keys: new Compartment(), look: new Compartment(), mode: new Compartment() }).current
  const [module, setModule] = useState<VisualMode | false | null>(null)
  const wantsVisual = visual && isTeX(store.current)
  /** The visual editor, once it is wanted and loaded. */
  const shownVisual = wantsVisual && module ? module : null
  const loadedKeys = useRef<Extension>([])
  const path = store.current
  const content = store.content(path)

  const appearance = () => {
    const p = settings.value
    return [
      p.lineNumbers && !shownVisual ? [lineNumbers(), foldGutter(), highlightActiveLineGutter()] : [],
      p.wrap || shownVisual ? EditorView.lineWrapping : [],
      p.closeBrackets ? closeBrackets() : [],
      EditorView.contentAttributes.of({ spellcheck: String(p.spellcheck), 'aria-label': 'Source editor' }),
      EditorView.darkTheme.of(dark),
    ]
  }

  const noteView = () => store.noteView(() => {
    const v = view.current
    if (!v || !shown.current) return null
    const { from, to } = v.state.selection.main
    return { path: shown.current, fromLine: v.state.doc.lineAt(from).number, toLine: v.state.doc.lineAt(to).number, text: v.state.sliceDoc(from, to) }
  })
  /** A cursor that was never moved starts in the text rather than before the preamble. */
  const intoText = (v: EditorView) => { if (shownVisual && v.state.selection.main.head === 0) v.dispatch({ selection: { anchor: shownVisual.startOf(v.state) } }) }
  const modeExtension = () => shownVisual?.visual(store) ?? []

  const newState = (doc: string) => EditorState.create({
    doc,
    extensions: [
      keys.of(loadedKeys.current),
      mode.of(modeExtension()),
      keymap.of([
        { key: 'Mod-Enter', run: () => { void store.compile(true); return true } },
        { key: 'Mod-s', run: () => { void store.compile(true); return true } },
        { key: 'Mod-Alt-j', run: () => { void store.showInPdf(); return true } },
        { key: 'Mod-b', run: wrapIn('textbf') },
        { key: 'Mod-i', run: wrapIn('textit') },
      ]),
      look.of(appearance()),
      highlightSpecialChars(), history(), drawSelection(), dropCursor(), rectangularSelection(),
      EditorState.allowMultipleSelections.of(true),
      indentOnInput(), indentUnit.of('  '), bracketMatching(), highlightActiveLine(), highlightSelectionMatches(), search({ top: true }), folding,
      // The mode is meant for TeX; in .bib files it still colours braces and commands sensibly.
      StreamLanguage.define({ ...stex, languageData: { ...stex.languageData, commentTokens: { line: '%' } } }),
      syntaxHighlighting(colours),
      // Comes first because the suggestion list handles Enter with the highest priority.
      Prec.highest(keymap.of([{ key: 'Tab', run: v => expandSnippet(v) || acceptCompletion(v) }, { key: 'Enter', run: enterAfterFullWord }])),
      autocompletion({ override: [latexCompletions(() => store)], icons: false }),
      keymap.of([...closeBracketsKeymap, ...searchKeymap, ...historyKeymap, ...foldKeymap, ...completionKeymap, ...defaultKeymap, indentWithTab]),
      theme,
      EditorView.updateListener.of(u => {
        if (u.docChanged && !u.transactions.some(t => t.annotation(fromStore))) store.edit(shown.current, u.state.doc.toString())
        if (u.selectionSet || u.docChanged || (u.focusChanged && u.view.hasFocus)) noteView()
        if (u.selectionSet || u.docChanged) {
          const line = u.state.doc.lineAt(u.state.selection.main.head).number
          if (line !== store.cursor.line) { store.cursor.line = line; store.cursor.changed() }
        }
      }),
    ],
  })

  useEffect(() => {
    const v = new EditorView({ parent: host.current! })
    view.current = v
    store.insertAtCursor = make => {
      const at = v.state.selection.main.head
      // Nothing may go into a file that is not in view.
      const text = shown.current === store.current && v.dom.offsetParent ? make(v.state.doc.toString(), at) : null
      if (text === null) return false
      v.dispatch({ changes: { from: at, insert: text }, selection: { anchor: at + text.length }, scrollIntoView: true, annotations: isolateHistory.of('full'), userEvent: 'input.paste' })
      v.focus()
      return true
    }
    return () => { v.destroy(); view.current = null; store.insertAtCursor = null; shown.current = ''; states.current.clear() }
  }, [])

  // Shows the current file, keeping cursor, scroll and undo history per file.
  useEffect(() => {
    const v = view.current
    if (!v) return
    // Renamed files keep their undo history and cursor.
    for (const { from, to } of store.moves.slice(movesSeen.current)) {
      const renamed = (p: string) => (p === from || p.startsWith(from + '/') ? to + p.slice(from.length) : p)
      shown.current = renamed(shown.current)
      states.current = new Map([...states.current].map(([p, s]) => [renamed(p), s]))
    }
    movesSeen.current = store.moves.length
    if (content === undefined) return
    if (shown.current !== path) {
      if (shown.current) states.current.set(shown.current, { state: v.state, scroll: v.scrollDOM.scrollTop })
      const kept = states.current.get(path)
      shown.current = path
      v.setState(kept?.state ?? newState(content))
      v.dispatch({ effects: [look.reconfigure(appearance()), keys.reconfigure(loadedKeys.current), ...(kept ? [mode.reconfigure(modeExtension())] : [])] })
      intoText(v)
      if (kept) requestAnimationFrame(() => { v.scrollDOM.scrollTop = kept.scroll })
      store.cursor.line = v.state.doc.lineAt(v.state.selection.main.head).number
      store.cursor.changed()
      noteView()
    }
    const doc = v.state.doc.toString()
    if (doc !== content) {
      // Replace only the part that differs so the cursor stays put.
      let start = 0
      while (start < doc.length && start < content.length && doc[start] === content[start]) start++
      let end = 0
      while (end < doc.length - start && end < content.length - start && doc[doc.length - 1 - end] === content[content.length - 1 - end]) end++
      v.dispatch({ changes: { from: start, to: doc.length - end, insert: content.slice(start, content.length - end) }, annotations: [fromStore.of(true), isolateHistory.of('full')], filter: false })
    }
  }, [path, content, store.moves])

  useEffect(() => {
    const v = view.current
    const jump = store.jump
    if (!v || !jump || jump.path !== path || shown.current !== path || jumped.current === jump.n) return
    jumped.current = jump.n
    const line = v.state.doc.line(Math.min(Math.max(1, jump.line), v.state.doc.lines))
    requestAnimationFrame(() => {
      v.dispatch({ selection: { anchor: line.from + /^\s*/.exec(line.text)![0].length }, effects: EditorView.scrollIntoView(line.from, { y: 'center' }) })
      v.focus()
    })
  }, [store.jump, path, content])

  useEffect(() => {
    if (visual && !module) import('./visual/index.ts').then(setModule, e => { report(e); setModule(false) })
    if (!shown.current) return
    const v = view.current!
    // Both views show the same place, although lines have other heights in each.
    const top = v.scrollDOM.scrollTop > 40 ? v.lineBlockAtHeight(v.scrollDOM.scrollTop).from : null
    v.dispatch({ effects: [mode.reconfigure(modeExtension()), look.reconfigure(appearance())] })
    intoText(v)
    if (top !== null) v.dispatch({ effects: EditorView.scrollIntoView(top, { y: 'start', yMargin: 0 }) })
  }, [visual, module])

  useEffect(() => { view.current?.dispatch({ effects: look.reconfigure(appearance()) }) },
    [prefs.lineNumbers, prefs.wrap, prefs.closeBrackets, prefs.spellcheck, dark])

  useEffect(() => {
    let live = true
    void keymapFor(prefs.keymap, { save: () => void store.compile(true) }).then(extension => {
      if (!live) return
      loadedKeys.current = extension
      if (shown.current) view.current?.dispatch({ effects: keys.reconfigure(extension) })
    })
    return () => { live = false }
  }, [prefs.keymap])

  useEffect(() => {
    const v = view.current
    if (!v || shown.current !== path) return
    const found = (store.result?.issues ?? []).filter(i => i.file === path && i.line && i.line <= v.state.doc.lines && i.level !== 'layout')
    v.dispatch(setDiagnostics(v.state, found.map(i => {
      const line = v.state.doc.line(i.line!)
      return { from: line.from + /^\s*/.exec(line.text)![0].length, to: line.to, severity: i.level === 'error' ? 'error' : 'warning', message: i.message }
    })))
  }, [store.result, path])

  return <>
    {shownVisual && content !== undefined && <shownVisual.Toolbar view={view} store={store} />}
    <div className={shownVisual ? 'editor visual' : 'editor'} ref={host} hidden={content === undefined || (wantsVisual && module === null)} />
  </>
}
