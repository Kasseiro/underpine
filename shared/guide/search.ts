import type { Entry } from './entry.ts'

/** Lower case without accents, and without the backslash so that "textbf" finds \textbf. */
const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[’‘]/g, "'")
const wordsOf = (text: string) => plain(text).match(/[\p{L}\p{N}][\p{L}\p{N}*+-]*/gu) ?? []

/** No letters or digits, or one character that is not on every keyboard. */
const isSign = (word: string) => /^([^\p{L}\p{N}]+|[^\x00-\x7f])$/u.test(word)

interface Known { entry: Entry; title: string; titleWords: string[]; names: string[]; words: string[]; signs: string[]; text: string; code: string }
let index: { of: readonly Entry[]; known: Known[] } | undefined

function indexOf(entries: readonly Entry[]): Known[] {
  if (index?.of !== entries) index = { of: entries, known: entries.map(entry => ({
    entry,
    title: plain(entry.title), titleWords: wordsOf(entry.title), words: wordsOf(entry.words ?? ''),
    names: (entry.names ?? '').split(/\s+/).map(n => n.replace(/^\\(?=[a-zA-Z])/, '').replace(/[[{].*/, '') || n).filter(Boolean),
    // Signs such as != and -> have no letters, so they are kept whole.
    signs: [entry.symbol ?? '', ...`${entry.names ?? ''} ${entry.words ?? ''}`.split(/\s+/).flatMap(w => [w, w.replace(/^\\(?=.)/, '')])].filter(w => w && (w === entry.symbol || isSign(w))),
    text: plain(entry.text), code: plain(entry.code ?? ''),
  })) }
  return index.known
}

/** True when one letter was added, left out, changed or swapped with its neighbour. */
export function nearly(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  if (a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i)) return true
  return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2)
}

/** How well one word of the query fits a page; 0 when it does not. `word` keeps the case, since \Delta is not \delta. */
function fit(word: string, low: string, k: Known): number {
  if (k.names.includes(word)) return 60
  let best = 0
  const names = k.names.map(n => n.toLowerCase())
  if (names.includes(low)) best = 50
  else if (k.titleWords.includes(low)) best = 40
  else if (k.words.includes(low)) best = 30
  else if (low.length > 1 && names.some(n => n.startsWith(low))) best = 24
  else if (low.length > 1 && k.titleWords.some(w => w.startsWith(low))) best = 22
  else if (low.length > 1 && k.words.some(w => w.startsWith(low))) best = 16
  else if (low.length > 2 && names.some(n => n.includes(low))) best = 12
  // Plurals and other endings: "matrices" is not found this way, but "tables" and "bolded" are.
  else if (low.length > 4 && [...k.titleWords, ...k.words].some(w => w.length > 3 && low.startsWith(w))) best = 12
  else if (low.length > 2 && (k.text.includes(low) || k.code.includes(low))) best = 5
  else if (low.length > 3 && [...names, ...k.titleWords, ...k.words].some(w => w.length > 3 && nearly(low, w))) best = [...names, ...k.titleWords].some(w => nearly(low, w)) ? 14 : 8
  return best
}

const filler = new Set('a an the to in of on is are do does i my how can what for with make add get put use using latex tex command symbol sign and'.split(' '))

/** The pages that fit a query, best first. Pages that explain a pasted error message come before all others. */
export function search(entries: readonly Entry[], query: string): Entry[] {
  const typed = query.trim()
  if (!typed) return []
  const known = indexOf(entries)
  const message = typed.replace(/^!\s*/, '').replace(/^\S+:\d+:\s*/, '').replace(/^(LaTeX|Package \S+|Class \S+) (Error|Warning): /, '')
  const all = typed.split(/\s+/)
  // A sign such as != or ≠ is looked up as it is; anything else by its words.
  const tokens = all.flatMap((t): { word: string; low: string; sign: boolean }[] =>
    known.some(k => k.signs.includes(t)) ? [{ word: t, low: t, sign: true }]
      : (t.replace(/^\\/, '').match(/[\p{L}\p{N}][\p{L}\p{N}*+-]*/gu) ?? []).map(word => ({ word, low: plain(word), sign: false })))
  const telling = tokens.filter(t => t.sign || (!filler.has(t.low) && t.low.length > 1))
  const wanted = telling.length ? telling : tokens
  const phrase = plain(typed.replace(/^\\/, ''))
  const found: { entry: Entry; score: number; hits: number }[] = []
  for (const k of known) {
    let score = 0
    let hits = 0
    for (const t of wanted) {
      const s = t.sign ? (k.signs.includes(t.word) ? 60 : 0) : Math.max(fit(t.word, t.low, k), /...s$/.test(t.low) ? fit(t.word, t.low.slice(0, -1), k) - 2 : 0)
      if (s) { hits++; score += s }
    }
    if (message.length > 7 && k.entry.matches?.test(message)) { hits = wanted.length; score += 1000 }
    if (!hits) continue
    // Pages about one package or about slides give way to the general page on the same thing.
    if ((k.entry.classes?.[0] === 'beamer' && !/slide|frame|beamer|present/.test(phrase)) || (k.entry.id.startsWith('pkg-') && !k.names.some(n => phrase.includes(n)))) score *= 0.6
    if (typed[0] === '\\' && k.names.includes(typed.slice(1))) score += 100
    if (k.title === phrase) score += 60
    else if (phrase.length > 3 && ` ${k.titleWords.join(' ')} `.includes(` ${phrase} `)) score += 25
    found.push({ entry: k.entry, score, hits })
  }
  // Pages with every word come alone if there are any; otherwise those with most of them.
  const most = Math.max(0, ...found.map(f => f.hits))
  if (wanted.length > 1 && most <= wanted.length / 2) return []
  return found.filter(f => f.hits === most).sort((a, b) => b.score - a.score).map(f => f.entry)
}

/** The page that explains a message from the compiler. */
export const explain = (errors: readonly Entry[], message: string) => errors.find(e => e.matches?.test(message))
