import { mkdtempSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { deflateSync } from 'node:zlib'
import { expect, it } from 'vitest'
import { comparePdfs } from '../server/comparePdfs.ts'

const folder = mkdtempSync(join(process.env.UNDERPINE_TEST_HOME!, 'pdf-'))
let n = 0
const file = (...objects: (string | [string, Buffer])[]) => {
  const parts = objects.map((o, i) => (typeof o === 'string' ? Buffer.from(`\n${i + 1} 0 obj\n${o}\nendobj`)
    : Buffer.concat([Buffer.from(`\n${i + 1} 0 obj\n<< /Length ${o[1].length} ${o[0]} >>\nstream\n`), o[1], Buffer.from('\nendstream\nendobj')])))
  const path = join(folder, `${n++}.pdf`)
  writeFileSync(path, Buffer.concat([Buffer.from('%PDF-1.5'), ...parts, Buffer.from('\n%%EOF')]))
  return path
}
const text = (s: string): [string, Buffer] => ['/Filter /FlateDecode', deflateSync(Buffer.from(s))]

it('ignores numbering but not content', async () => {
  const font = (name: string) => `<< /BaseFont /${name} >>`
  const a = file('<< /Font << /F1 2 0 R >> >>', font('A'), text('/F1 10 Tf (Hi) Tj'))
  expect(await comparePdfs(a, file(font('A'), text('/F7 10 Tf (Hi) Tj'), '<< /Font << /F7 1 0 R >> >>'))).toBe(true)
  expect(await comparePdfs(a, file('<< /Font << /F1 2 0 R >> >>', font('B'), text('/F1 10 Tf (Hi) Tj')))).toBe(false)
  expect(await comparePdfs(a, file('<< /Font << /F1 2 0 R >> >>', font('A'), text('/F1 10 Tf (Ho) Tj')))).toBe(false)
})
it('gives up on files built to exhaust it', { timeout: 15_000 }, async () => {
  const bomb = file(text('0'.repeat(150_000_000)))
  expect(await comparePdfs(bomb, bomb)).toBe(false)
  const slow = file(`<< ${'/W['.repeat(100_000)} >>`)
  const began = Date.now()
  await comparePdfs(slow, slow)
  expect(Date.now() - began).toBeLessThan(5000)
})
