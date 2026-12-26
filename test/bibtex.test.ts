import { describe, expect, it } from 'vitest'
import { balanced, familyNames, findDuplicates, formatEntry, parseBib, parseStrings, plain, putEntry, removeEntry, shortAuthors, suggestKey } from '../shared/bibtex.ts'

const sample = `% my library
@string{cj = "The Computer Journal"}

@article{knuth84,
  author = "Knuth, Donald E.",
  title = {The {\\TeX}book, a {B}ook},
  journal = cj,
  month = jan # "~1",
  year = 1984
}

@book(lamport, title = {A, B}, author={Lamport, Leslie})
`

describe('bibtex', () => {
  it('reads quotes, braces, macros and parentheses', () => {
    const [a, b] = parseBib(sample)
    expect(a).toMatchObject({ type: 'article', key: 'knuth84', fields: { author: 'Knuth, Donald E.', journal: 'cj', month: 'jan # "~1"', year: '1984' } })
    expect(b).toMatchObject({ key: 'lamport', fields: { title: 'A, B' } })
    expect(sample.slice(b.start, b.end)).toMatch(/^@book\(.*\)$/)
  })
  it('skips an unfinished entry without losing the next one', () => {
    expect(parseBib('@article{a, title = {oops\n\n@book{b, title={Fine}}').map(e => e.key)).toEqual(['b'])
    expect(parseBib('@article{a, title \n@book{b, title={Fine}}').map(e => e.key)).toEqual(['b'])
  })
  it('edits one entry and leaves everything else as written', () => {
    const [a, b] = parseBib(sample)
    const out = putEntry(sample, { ...a, fields: { ...a.fields, year: '1985' } }, a)
    expect(out).toContain('% my library\n@string{cj = "The Computer Journal"}')
    expect(out).toContain('journal = cj,')
    expect(out).toContain('month   = jan # "~1",')
    expect(out).toContain('year    = {1985},')
    expect(out).toContain(sample.slice(b.start, b.end))
  })
  it('adds and removes entries', () => {
    const e = { type: 'misc', key: 'x', fields: { title: 'T', note: '' } }
    expect(putEntry('', e)).toBe('@misc{x,\n  title = {T},\n}\n')
    const two = putEntry(putEntry('', e), { ...e, key: 'y' })
    expect(removeEntry(two, parseBib(two)[0])).toBe(formatEntry({ ...e, key: 'y' }) + '\n')
  })
  it('makes readable text and keys', () => {
    expect(plain('G{\\"o}del and Erd\\H{o}s, {\\O}re \\& \\v{C}ech, \\\'{\\i}')).toBe('Gödel and Erdős, Øre & Čech, í')
    const fields = { author: 'M{\\"u}ller, Jan and Doe, Jane and Roe, R.', title: 'On the Origin', year: '2020' }
    expect(shortAuthors({ fields })).toBe('Müller et al.')
    expect(suggestKey({ fields }, new Set())).toBe('muller2020origin')
    expect(suggestKey({ fields }, new Set(['muller2020origin']))).toBe('muller2020origina')
  })
  it('finds duplicates by key, DOI and title', () => {
    const entries = parseBib(`@misc{a, doi={10.1/X}, title={One long title}, year=2000}
      @misc{b, doi={https://doi.org/10.1/x}} @misc{c, title={One Long {T}itle}, year=2000} @misc{d, title={Other thing here}}`)
    expect(findDuplicates(entries).map(g => g.map(e => e.key))).toEqual([['a', 'b', 'c']])
  })
  it('spots unbalanced values', () => {
    expect([balanced('a {b}'), balanced('a {b'), balanced('a} {b'), balanced('\\{'), balanced('x\\')]).toEqual([true, false, false, false, true])
  })
  it('reads keys with parentheses and keeps comments inside an entry', () => {
    const text = '@article{S0140-6736(20)30183-5,\n  % check this\n  title = {A},\n  file = {C:\\dir\\},\n}'
    const [e] = parseBib(text)
    expect(e).toMatchObject({ key: 'S0140-6736(20)30183-5', fields: { title: 'A', file: 'C:\\dir\\' }, comments: ['% check this'] })
    expect(parseBib(putEntry(text, e, e))[0].comments).toEqual(['% check this'])
  })
  it('keeps groups together in names and compares authors of equal titles', () => {
    expect(familyNames('{Ministry of Health and Welfare} and Doe, J.')).toEqual(['Ministry of Health and Welfare', 'Doe'])
    expect(findDuplicates(parseBib('@misc{a,title={Introduction},author={A, X},year=1}@misc{b,title={Introduction},author={B, X},year=1}'))).toEqual([])
  })
  it('finds string definitions', () => {
    expect([...parseStrings(sample)]).toEqual([['cj', '@string{cj = "The Computer Journal"}']])
  })
})
