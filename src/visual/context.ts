import { plain, shortAuthors, yearOf } from '../../shared/bibtex.ts'
import { resolveInput } from '../../shared/latex.ts'
import { isImageFile } from '../../shared/types.ts'
import type { LibraryEntry, ProjectStore } from '../store.ts'

export interface Shown { text: string; title: string; missing: boolean }
/** What the visual editor knows about the rest of the project. */
export interface Context {
  macros: Record<string, string>
  /** Titles of the environments made with \newtheorem. */
  theorems: Record<string, string>
  cite: (command: string, keys: string, options: string[]) => Shown
  ref: (command: string, key: string) => Shown
  file: (name: string) => string | undefined
  image: (name: string) => { path: string; url: string; kind: 'picture' | 'pdf' | 'other' } | null
  open: (path: string) => void
}

/** Reads the group in braces at `i`. */
function braces(text: string, i: number): string | null {
  if (text[i] !== '{') return null
  for (let at = i, depth = 0; at < text.length && at < i + 4000; at++) {
    if (text[at] === '\\') at++
    else if (text[at] === '{') depth++
    else if (text[at] === '}' && --depth === 0) return text.slice(i + 1, at)
  }
  return null
}

/** The simple macros and theorem names a file defines. Those with a default argument are left out, as KaTeX has no such thing. */
export function definitions(text: string): Pick<Context, 'macros' | 'theorems'> {
  const macros: Record<string, string> = {}
  const theorems: Record<string, string> = {}
  const pattern = /%[^\n]*|\\(?:(?:re|provide)?(?:new)?command|DeclareRobustCommand|DeclareMathOperator|def|newtheorem)(\*?)\s*\{?\s*(\\?[a-zA-Z]+\*?)\s*\}?\s*(?:\[([^\]\n]*)\])?\s*(?=\{)|\\[\s\S]/g
  for (const m of text.matchAll(pattern)) {
    if (!m[2]) continue
    const body = braces(text, m.index + m[0].length)
    if (body === null) continue
    if (m[0].startsWith('\\newtheorem')) theorems[m[2]] = plain(body)
    else if (m[2][0] === '\\') macros[m[2]] = m[0].startsWith('\\DeclareMath') ? `\\operatorname${m[1]}{${body}}` : body
  }
  return { macros, theorems }
}

const statements: Record<string, string> = Object.fromEntries(
  ['theorem', 'lemma', 'proposition', 'corollary', 'definition', 'remark', 'example', 'claim', 'conjecture', 'assumption', 'note'].map(n => [n, n[0].toUpperCase() + n.slice(1)]))

export const emptyContext: Context = {
  macros: {}, theorems: statements, cite: (_, keys) => ({ text: keys, title: '', missing: true }), ref: (_, key) => ({ text: key, title: '', missing: true }),
  file: () => undefined, image: () => null, open: () => {},
}

/** Puts the citation the way the usual author-year styles do. */
export function citation(command: string, keys: string, options: string[], find: (key: string) => LibraryEntry | undefined): Shown {
  const list = keys.split(',').map(k => k.trim()).filter(Boolean)
  const found = list.map(find)
  const inText = /^(text|foot)?cite(t|s)?$|author|year|^(Text|C)ite/.test(command) && !/^(cite|cites|footcite)$/.test(command)
  const [before, after] = options.length > 1 ? options : ['', options[0] ?? '']
  const names = list.map((key, i) => {
    const e = found[i]
    if (!e) return `${key}?`
    const who = shortAuthors(e) || plain(e.fields.title ?? '') || key
    const year = yearOf(e)
    if (/author/i.test(command)) return who
    if (/year/i.test(command)) return year
    if (inText) return year || after ? `${who} (${[year, plain(after)].filter(Boolean).join(', ')})` : who
    return `${who} ${year}`.trim()
  })
  const joined = names.join('; ')
  const text = inText ? joined : `(${[plain(before), joined].filter(Boolean).join(' ')}${after ? `, ${plain(after)}` : ''})`
  return { text, missing: !list.length || found.some(e => !e), title: list.map((key, i) => (found[i] ? `${key}: ${plain(found[i].fields.title ?? '')}` : `${key} is not in the references`)).join('\n') }
}

const readable = (label: string) => label.replace(/^[a-zA-Z]{1,5}:/, '').replace(/[-_:]+/g, ' ').trim() || label

/** Gathers the context again when asked, and hands back the same one while nothing in it has changed. */
export function contextOf(store: ProjectStore): () => Context {
  const known = new Map<string, { content: string; found: ReturnType<typeof definitions> }>()
  let last: { signature: string; entries: LibraryEntry[]; context: Context } | null = null
  return () => {
    const macros: Record<string, string> = {}
    const theorems = { ...statements }
    const folders = ['']
    for (const [path, { content }] of store.sources) {
      if (!/\.(tex|ltx|sty|cls)$/i.test(path)) continue
      let file = known.get(path)
      if (file?.content !== content) known.set(path, (file = { content, found: definitions(content) }))
      Object.assign(macros, file!.found.macros)
      Object.assign(theorems, file!.found.theorems)
    }
    const main = store.config.mainFile
    const base = main.slice(0, main.lastIndexOf('/') + 1)
    for (const m of (store.content(main) ?? '').matchAll(/\\graphicspath\s*\{((?:\s*\{[^{}]*\})+)/g)) for (const f of m[1].matchAll(/\{([^{}]*)\}/g)) folders.push(f[1].replace(/^\.\//, ''))
    const { entries, index } = store.library
    // The heading right above a label names it better than its key does.
    const titles = new Map(store.outline.map(h => [`${h.path}:${h.line}`, h.title]))
    const labels = new Map(index.labels.map(l => [l.name, { path: l.path, title: titles.get(`${l.path}:${l.line}`) ?? titles.get(`${l.path}:${l.line - 1}`) }]))
    const files = store.files.filter(f => f.kind === 'file').map(f => f.path)
    const signature = JSON.stringify([macros, theorems, folders, base, files, [...labels], [...index.bibitems]])
    if (last?.signature === signature && last.entries === entries) return last.context

    const byKey = new Map<string, LibraryEntry>()
    for (const e of entries) for (const key of [e.key, ...(e.fields.ids?.split(',').map(s => s.trim()) ?? [])]) if (!byKey.has(key)) byKey.set(key, e)
    const has = new Set(files)
    const inProject = (name: string) => [base + name, name]
    const context: Context = {
      macros, theorems,
      cite: (command, keys, options) => citation(command, keys, options, key => byKey.get(key)),
      ref: (command, key) => {
        const label = labels.get(key)
        const name = label?.title ?? readable(key)
        const text = command === 'eqref' ? `(${name})` : /page/.test(command) ? `page of ${name}` : name
        return { text: label ? text : `${key}?`, missing: !label, title: label ? `${key}, in ${label.path}` : `There is no label called ${key}` }
      },
      file: name => inProject(name).map(n => resolveInput(n, p => has.has(p))).find(Boolean),
      image: name => {
        const clean = name.replace(/^\.\//, '')
        for (const folder of folders) for (const at of inProject(folder + clean)) for (const end of ['', '.pdf', '.png', '.jpg', '.jpeg', '.svg', '.eps']) {
          const path = at + end
          if (has.has(path)) return { path, url: store.api.rawUrl(path), kind: isImageFile(path) ? 'picture' : /\.pdf$/i.test(path) ? 'pdf' : 'other' }
        }
        return null
      },
      open: path => store.open(path),
    }
    last = { signature, entries, context }
    return context
  }
}
