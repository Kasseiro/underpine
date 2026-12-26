import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { hasTex, project } from './compile.helper.ts'

it.skipIf(!hasTex)('compiles slides', { timeout: 120_000 }, async () => {
  const { app, compile } = await project('Slides', 'Presentation')
  expect(await compile()).toMatchObject({ status: 'ok' })
  await app.close()
})
it.skipIf(!hasTex)('works with classic BibTeX, XeLaTeX and a main file in a subfolder', { timeout: 120_000 }, async () => {
  const { app, call, compile, at } = await project('Classic', 'Article')
  const dir = join(process.env.UNDERPINE_PROJECTS!, 'Classic')
  await call('POST', `${at}/files`, { path: 'sub', kind: 'folder' })
  writeFileSync(join(dir, 'sub/doc.tex'), '\\documentclass{article}\\begin{document}\\cite{knuth1984literate}\\bibliographystyle{plain}\\bibliography{references}\\end{document}')
  await call('PUT', `${at}/config`, { mainFile: 'sub/doc.tex', engine: 'xelatex' })
  const r = await compile()
  expect(r.issues).toEqual([])
  expect(r.status).toBe('ok')
  await app.close()
})
it.skipIf(!hasTex)('does not show the PDF of a deleted project with the same name', { timeout: 60_000 }, async () => {
  const { app, call, compile, dir, at } = await project('Again', 'Blank')
  expect((await compile()).pdfVersion).not.toBeNull()
  rmSync(dir, { recursive: true })
  await call('POST', '/api/projects', { name: 'Again', template: 'Blank' })
  expect((await call('POST', `${at}/open`, { known: {} })).json().pdfVersion).toBeNull()
  await app.close()
})
const eps = '%!PS-Adobe-3.0 EPSF-3.0\n%%BoundingBox: 0 0 80 60\n0 0 80 60 rectfill\n%%EOF\n'
it.skipIf(!hasTex)('makes a PDF of an EPS picture, and warns about one that was not converted', { timeout: 60_000 }, async () => {
  const { app, compile, dir } = await project('Pictures', 'Blank')
  const add = (path: string, payload: string) => app.inject({ method: 'POST', url: `/api/projects/Pictures/upload?path=${path}`, payload: Buffer.from(payload), headers: { host: 'localhost', 'x-underpine-key': 'k'.repeat(43), 'content-type': 'application/octet-stream' } })
  expect((await add('a.eps', eps)).json()).toEqual({ path: 'a.pdf' })
  expect(readFileSync(join(dir, 'a.pdf'), 'latin1')).toMatch(/^%PDF/)
  expect((await add('bad.eps', '(/etc/hostname) (r) file nonsense')).statusCode).toBe(400)
  expect(existsSync(join(dir, 'bad.pdf'))).toBe(false)
  writeFileSync(join(dir, 'b.eps'), eps)
  const page = (body: string) => writeFileSync(join(dir, 'main.tex'), `\\documentclass{article}\\usepackage{graphicx}\\begin{document}Hi ${body}\\end{document}`)
  page('\\includegraphics{a}')
  expect((await compile()).issues).toEqual([])
  page('\\includegraphics{b.eps}')
  expect((await compile()).issues).toContainEqual(expect.objectContaining({ level: 'warning', message: expect.stringContaining('b.eps') }))
  await app.close()
})
