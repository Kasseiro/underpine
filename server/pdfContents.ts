import { createHash } from 'node:crypto'
import { readFileSync, statSync } from 'node:fs'
import { parentPort, workerData } from 'node:worker_threads'
import { inflateSync } from 'node:zlib'

const hash = (data: string | Buffer) => createHash('sha256').update(data).digest('base64url')

/**
 * A fingerprint of everything in a pdfTeX file except what may differ between two equal
 * documents: object numbers, font numbers and the file ID. Throws on a file it cannot read.
 */
function pdfContents(pdf: Buffer): string {
  /** What all streams together may unpack to. A few bytes can otherwise grow to gigabytes. */
  let budget = 100_000_000
  const text = pdf.toString('latin1')
  const objects = new Map<string, { dict: string; stream?: Buffer }>()
  const start = /(?:^|\n)(\d+) 0 obj\s/g
  for (let m = start.exec(text); m; m = start.exec(text)) {
    const end = /stream\r?\n|endobj/g
    end.lastIndex = start.lastIndex
    const stop = end.exec(text)
    if (!stop) throw new Error('Unfinished object')
    const dict = text.slice(start.lastIndex, stop.index)
    start.lastIndex = end.lastIndex
    if (stop[0] === 'endobj') { objects.set(m[1], { dict }); continue }
    const length = Number(/\/Length (\d+)(?! \d+ R)/.exec(dict)?.[1] ?? NaN)
    if (Number.isNaN(length)) throw new Error('Stream without a length')
    const raw = pdf.subarray(end.lastIndex, end.lastIndex + length)
    start.lastIndex = end.lastIndex + length
    if (/\/Type\s*\/XRef/.test(dict)) { objects.set(m[1], { dict }); continue }
    const stream = /\/FlateDecode/.test(dict) && !/\/DecodeParms/.test(dict) ? inflateSync(raw, { maxOutputLength: Math.max(1, budget) }) : raw
    budget -= stream.length
    if (!/\/Type\s*\/ObjStm/.test(dict)) { objects.set(m[1], { dict, stream }); continue }
    const first = Number(/\/First (\d+)/.exec(dict)?.[1])
    const inner = stream.toString('latin1')
    const table = inner.slice(0, first).trim().split(/\s+/)
    for (let i = 0; i < table.length; i += 2) {
      objects.set(table[i], { dict: inner.slice(first + Number(table[i + 1]), table[i + 3] ? first + Number(table[i + 3]) : undefined) })
    }
  }
  if (!objects.size) throw new Error('No objects found')

  const plain = (dict: string) => dict
    .replace(/\b\d+ 0 R\b/g, 'R').replace(/\/(Length|Size|Index|W)\s*(\[[^[\]]*\]|\d+)/g, '')
    .replace(/\/Name \/F\d+/g, '').replace(/\/ID\s*\[[^[\]]*\]/g, '').replace(/\s+/g, ' ').trim()
  // pdfTeX calls fonts /F1, /F2 and so on; use the font itself instead.
  const fonts = new Map<string, string>()
  for (const { dict } of objects.values()) {
    for (const [, name, target] of dict.matchAll(/\/(F\d+) (\d+) 0 R/g)) fonts.set(name, hash(plain(objects.get(target)?.dict ?? '')))
  }
  const named = (dict: string) => dict.replace(/\/Font\s*<<([^<>]*)>>/g, (_, list: string) =>
    `/Font ${[...list.matchAll(/\/(F\d+) \d+ 0 R/g)].map(m => fonts.get(m[1])).sort().join()}`)
  const parts = [...objects.values()].map(({ dict, stream }) => plain(named(dict)) + (stream
    ? hash(Buffer.from(stream.toString('latin1').replace(/\/(F\d+)(?= [\d.]+ Tf)/g, (whole, f) => fonts.get(f) ?? whole)
      // Setting the same colour twice in a row changes nothing.
      .replace(/(0 g 0 G\n)+/g, '$1'), 'latin1')) : ''))
  return hash(parts.sort().join('\n'))
}

const [a, b] = workerData as [string, string]
const small = [a, b].every(f => statSync(f).size < 20_000_000)
parentPort!.postMessage(small && pdfContents(readFileSync(a)) === pdfContents(readFileSync(b)))
