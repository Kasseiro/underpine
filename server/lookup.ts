import { balanced, formatEntry, parseBib, type EntryDraft } from '../shared/bibtex.ts'
import { HttpError } from './files.ts'

export type Identifier = { kind: 'doi' | 'arxiv' | 'isbn'; value: string }

export function identify(input: string): Identifier | null {
  const text = input.trim()
  const arxiv = /^(?:arxiv:\s*|https?:\/\/(?:www\.)?arxiv\.org\/(?:abs|pdf|html)\/|(?:https?:\/\/doi\.org\/)?10\.48550\/arxiv\.)?(\d{4}\.\d{4,5}|[a-z-]+(?:\.[A-Z]{2})?\/\d{7})(?:v\d+)?(?:\.pdf)?$/i.exec(text)
  if (arxiv) return { kind: 'arxiv', value: arxiv[1] }
  const doi = /(10\.\d{4,9}\/\S+)$/.exec(text)
  if (doi) return { kind: 'doi', value: doi[1].replace(/[.,;]+$/, '') }
  const isbn = text.replace(/^isbn(-1[03])?:?\s*/i, '').replace(/[\s-]/g, '').toUpperCase()
  if (validIsbn(isbn)) return { kind: 'isbn', value: isbn }
  return null
}

function validIsbn(s: string): boolean {
  if (/^\d{9}[\dX]$/.test(s)) return [...s].reduce((sum, c, i) => sum + (c === 'X' ? 10 : +c) * (10 - i), 0) % 11 === 0
  if (/^97[89]\d{10}$/.test(s)) return [...s].reduce((sum, c, i) => sum + +c * (i % 2 ? 3 : 1), 0) % 10 === 0
  return false
}

async function get(url: string, accept: string): Promise<string> {
  let response: Response
  try {
    response = await fetch(url, { headers: { Accept: accept, 'User-Agent': 'Underpine' }, signal: AbortSignal.timeout(15_000) })
  } catch {
    throw new HttpError(502, 'The lookup service could not be reached. Check your internet connection.')
  }
  if (response.status === 404) throw new HttpError(404, 'Nothing was found for that identifier.')
  if (!response.ok) throw new HttpError(502, `The lookup service answered with an error (${response.status}). Try again in a moment.`)
  const chunks: Uint8Array[] = []
  let size = 0
  for await (const chunk of response.body ?? []) {
    size += chunk.length
    if (size > 1_000_000) throw new HttpError(502, 'The lookup service sent far more than a reference.')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks).toString('utf8')
}

/** Commands that do things instead of describing text. They have no place in a reference. */
const active = /\\(immediate|write|read|input|include|open(in|out)|close(in|out)|directlua|latelua|lua\w*|catcode|csname|scantokens|special|pdf\w+|ShellEscape|[egx]?def|let|futurelet|(re)?newcommand|providecommand|AtBegin\w+|AtEnd\w+|every\w+|loop|usepackage|RequirePackage)(?![a-zA-Z])|\^\^/

/** Registries send HTML entities and bare ampersands that LaTeX cannot take. */
export function clean(entry: EntryDraft): EntryDraft {
  const verbatim = new Set(['url', 'doi', 'eprint', 'file'])
  const fields: Record<string, string> = {}
  for (const [name, value] of Object.entries(entry.fields)) {
    let v = value.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/<\/?[a-z][^<>]*>/gi, '').replace(/\s+/g, ' ').trim()
    if (!verbatim.has(name)) v = v.replace(/(^|[^\\])([&%#])/g, '$1\\$2')
    if (!balanced(v) || active.test(v)) throw new HttpError(502, `The answer has something unusual in the field “${name}”, so it was not used. Add this reference by hand.`)
    if (name === 'pages') v = v.replace(/[–—]/g, '--')
    if (v) fields[name] = v
  }
  if (fields.doi && fields.url && /doi\.org\//.test(fields.url)) delete fields.url
  if (/^[a-z]{3}$/i.test(entry.raw?.month ?? '')) return { type: entry.type, key: entry.key, fields, raw: { month: entry.raw!.month } }
  return { type: entry.type, key: entry.key, fields }
}

export async function lookup(input: string): Promise<string> {
  const id = identify(input)
  if (!id) throw new HttpError(400, 'That is not a DOI, arXiv ID or ISBN.')
  if (id.kind === 'isbn') {
    const data = JSON.parse(await get(`https://openlibrary.org/api/books?bibkeys=ISBN:${id.value}&format=json&jscmd=data`, 'application/json'))
    const book = data[`ISBN:${id.value}`]
    if (!book) throw new HttpError(404, 'Open Library has no book with that ISBN.')
    // Anyone can edit Open Library, and it holds plain text, so TeX's own characters are dropped.
    const text = (value: unknown) => String(value ?? '').replace(/[\\{}]/g, '')
    const names = (list?: { name: string }[]) => (list ?? []).map(a => text(a.name)).join(' and ')
    return formatEntry(clean({
      type: 'book', key: 'book',
      fields: {
        author: names(book.authors),
        title: text(book.title) + (book.subtitle ? `: ${text(book.subtitle)}` : ''),
        publisher: names(book.publishers),
        year: /\d{4}/.exec(book.publish_date ?? '')?.[0] ?? '',
        isbn: id.value,
      },
    }))
  }
  const text = id.kind === 'arxiv'
    ? await get(`https://arxiv.org/bibtex/${id.value}`, 'text/plain')
    : await get(`https://doi.org/${encodeURI(id.value).replace(/[?#]/g, encodeURIComponent)}`, 'application/x-bibtex')
  const entry = parseBib(text)[0]
  if (!entry) throw new HttpError(404, 'Nothing was found for that identifier.')
  return formatEntry(clean(entry))
}
