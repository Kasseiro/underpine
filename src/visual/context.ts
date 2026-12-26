import { plain, shortAuthors, yearOf } from '../../shared/bibtex.ts'
import { group, resolveInput } from '../../shared/latex.ts'
import { isImageFile } from '../../shared/types.ts'
import type { LibraryEntry, ProjectStore } from '../store.ts'
import { statements } from './scan.ts'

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

/** Longer macros are left out: used often enough, they would make a formula of any size. */
const longestMacro = 150

/** The simple macros and theorem names a file defines. Those with a default argument are left out, as KaTeX has no such thing. */
export function definitions(text: string): Pick<Context, 'macros' | 'theorems'> {
  const macros: Record<string, string> = {}
  const theorems: Record<string, string> = {}
  // No two optional spaces may meet here, or a long row of them takes forever.
  const pattern = /%[^\n]*|\\(?:(?:re|provide)?(?:new)?command|DeclareRobustCommand|DeclareMathOperator|def|newtheorem)(\*?)\s*(?:\{\s*)?(\\?[a-zA-Z]+\*?)\s*(?:\}\s*)?(?:\[([^\]\n]{0,99})\]\s*)?(?=\{)|\\[\s\S]/g
  for (const m of text.matchAll(pattern)) {
    if (!m[2]) continue
    const at = m.index + m[0].length
    const body = group(text.slice(at, at + longestMacro), 0, '{', '}')?.text
    if (body === undefined) continue
    if (m[0].startsWith('\\newtheorem')) theorems[m[2]] = plain(body)
    else if (m[2][0] === '\\') macros[m[2]] = m[0].startsWith('\\DeclareMath') ? `\\operatorname${m[1]}{${body}}` : body
  }
  return { macros, theorems }
}

const titles: Record<string, string> = Object.fromEntries([...statements].filter(n => n !== 'proof').map(n => [n, n[0].toUpperCase() + n.slice(1)]))

export const emptyContext: Context = {
  macros: {}, theorems: titles, cite: (_, keys) => ({ text: keys, title: '', missing: true }), ref: (_, key) => ({ text: key, title: '', missing: true }),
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
    const theorems = { ...titles }
    let folders = ['']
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
    folders = folders.slice(0, 50)
    const { entries, index } = store.library
    // The heading right above a label names it better than its key does.
    const headings = new Map(store.outline.map(h => [`${h.path}:${h.line}`, h.title]))
    const labels = new Map(index.labels.map(l => [l.name, { path: l.path, title: headings.get(`${l.path}:${l.line}`) ?? headings.get(`${l.path}:${l.line - 1}`) }]))
    const files = store.files.filter(f => f.kind === 'file').map(f => [f.path, f.modified] as const)
    const signature = JSON.stringify([macros, theorems, folders, base, files, [...labels], [...index.bibitems]])
    if (last?.signature === signature && last.entries === entries) return last.context

    const byKey = new Map<string, LibraryEntry>()
    for (const e of entries) for (const key of [e.key, ...(e.fields.ids?.split(',').map(s => s.trim()) ?? [])]) if (!byKey.has(key)) byKey.set(key, e)
    const has = new Map(files)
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
          if (has.has(path)) return { path, url: `${store.api.rawUrl(path)}&v=${has.get(path)}`, kind: isImageFile(path) ? 'picture' : /\.pdf$/i.test(path) ? 'pdf' : 'other' }
        }
        return null
      },
      open: path => store.open(path),
    }
    last = { signature, entries, context }
    return context
  }
}
