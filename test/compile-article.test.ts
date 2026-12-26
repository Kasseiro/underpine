import { existsSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { hasTex, project } from './compile.helper.ts'

it.skipIf(!hasTex)('compiles, reports errors and links source to PDF', { timeout: 120_000 }, async () => {
  const { app, call, at } = await project('My paper é', 'Article')
  const dir = join(process.env.UNDERPINE_PROJECTS!, 'My paper é')
  const first = (await call('POST', `${at}/compile`)).json()
  expect(first.issues.filter((i: { level: string }) => i.level !== 'layout')).toEqual([])
  expect(first).toMatchObject({ status: 'ok', pdfVersion: expect.any(String) })
  expect(readdirSync(dir).sort()).toEqual(['main.tex', 'references.bib'])
  expect((await call('GET', `${at}/pdf`)).rawPayload.subarray(0, 5).toString()).toBe('%PDF-')

  const { box } = (await call('GET', `${at}/to-pdf?path=main.tex&line=43`)).json()
  expect(box.page).toBe(1)
  const { place } = (await call('GET', `${at}/to-source?page=1&x=${box.x + 5}&y=${box.y + box.height / 2}`)).json()
  expect(place.path).toBe('main.tex')
  expect(Math.abs(place.line - 43)).toBeLessThanOrEqual(3)

  // A template must not be able to run programs through shell escape or its own latexmkrc.
  writeFileSync(join(dir, 'latexmkrc'), `system("touch '${dir}/ran-rc'");`)
  writeFileSync(join(dir, 'main.tex'), `\\documentclass{article}\\begin{document}\\immediate\\write18{touch ran-shell}\nHi \\nosuch{} \\cite{gone}\n\\end{document}\n`)
  const second = (await call('POST', `${at}/compile`)).json()
  expect(second.status).toBe('errors')
  expect(second.issues).toContainEqual(expect.objectContaining({ level: 'error', message: 'Undefined command \\nosuch', file: 'main.tex', line: 2 }))
  expect(second.issues).toContainEqual(expect.objectContaining({ level: 'warning', message: expect.stringContaining('gone'), line: 2 }))
  expect(existsSync(join(dir, 'ran-shell')) || existsSync(join(dir, 'ran-rc'))).toBe(false)
  // A fatal error must not take away the last PDF that worked.
  writeFileSync(join(dir, 'main.tex'), '\\documentclass{article}\\begin{document}\\textbf{never closed\n\n\\end{document')
  const third = (await call('POST', `${at}/compile`)).json()
  expect(third).toMatchObject({ status: 'failed', pdfVersion: second.pdfVersion })
  expect((await call('GET', `${at}/pdf`)).statusCode).toBe(200)
  await app.close()
})
