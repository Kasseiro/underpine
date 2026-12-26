import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { buildFolder } from '../server/compile.ts'
import { trialsDone } from '../server/preamble.ts'
import { hasTex, project } from './compile.helper.ts'

const verdict = (dir: string) => JSON.parse(readFileSync(join(buildFolder(dir, 'main.tex'), 'preamble/verdict.json'), 'utf8'))
const mode = (dir: string) => readFileSync(join(buildFolder(dir, 'main.tex'), 'mode'), 'utf8')

it.skipIf(!hasTex)('starts from a saved preamble only while that is proven safe', { timeout: 90_000 }, async () => {
  const { app, compile, dir } = await project('Fast', 'Article')
  const main = join(dir, 'main.tex')
  writeFileSync(join(dir, 'local.sty'), '\\newcommand{\\hello}{first}')
  writeFileSync(main, readFileSync(main, 'utf8').replace('\\begin{document}', '\\usepackage{local}\\begin{document}\\typeout{SAYS \\hello}'))
  const edit = () => writeFileSync(main, readFileSync(main, 'utf8').replace('Report', 'Report again'))
  expect((await compile()).status).toBe('ok')
  await trialsDone()
  expect(verdict(dir).good).toBe(true)
  edit()
  expect(await compile()).toMatchObject({ status: 'ok', issues: [] })
  expect(mode(dir)).toMatch(/fast$/)

  // A changed package has to be noticed even though the main file is the same.
  writeFileSync(join(dir, 'local.sty'), '\\newcommand{\\hello}{second one}')
  expect((await compile()).log).toContain('SAYS second one')
  expect(mode(dir)).not.toMatch(/fast$/)
  await trialsDone()

  // Errors come from a normal run and still have the right place.
  writeFileSync(main, readFileSync(main, 'utf8').replace('Report', '\\nosuch Report'))
  expect(await compile()).toMatchObject({ status: 'errors', issues: [{ message: 'Undefined command \\nosuch', file: 'main.tex' }] })
  await app.close()
})
it.skipIf(!hasTex)('refuses a saved preamble that would change the PDF', { timeout: 60_000 }, async () => {
  const { app, compile, dir } = await project('Lossy', 'Blank')
  writeFileSync(join(dir, 'main.tex'), '\\documentclass{article}\\usepackage{amsmath}\\pdfinfo{/Subject (Lost)}\n\\begin{document}Hi\\end{document}')
  await compile()
  await trialsDone()
  expect(verdict(dir).good).toBe(false)
  await app.close()
})
