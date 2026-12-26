import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { hasTex, project } from './compile.helper.ts'

it.skipIf(!hasTex)('compiles slides', { timeout: 120_000 }, async () => {
  const { app, call, at } = await project('Slides', 'Presentation')
  expect((await call('POST', `${at}/compile`)).json()).toMatchObject({ status: 'ok' })
  await app.close()
})
it.skipIf(!hasTex)('works with classic BibTeX, XeLaTeX and a main file in a subfolder', { timeout: 120_000 }, async () => {
  const { app, call, at } = await project('Classic', 'Article')
  const dir = join(process.env.UNDERPINE_PROJECTS!, 'Classic')
  await call('POST', `${at}/files`, { path: 'sub', kind: 'folder' })
  writeFileSync(join(dir, 'sub/doc.tex'), '\\documentclass{article}\\begin{document}\\cite{knuth1984literate}\\bibliographystyle{plain}\\bibliography{references}\\end{document}')
  await call('PUT', `${at}/config`, { mainFile: 'sub/doc.tex', engine: 'xelatex' })
  const r = (await call('POST', `${at}/compile`)).json()
  expect(r.issues).toEqual([])
  expect(r.status).toBe('ok')
  await app.close()
})
