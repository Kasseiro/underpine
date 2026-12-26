import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { pdfReady } from '../server/compile.ts'
import { hasTex, project } from './compile.helper.ts'

it.skipIf(!hasTex)('shows the first pass early and compiles one chapter alone', { timeout: 90_000 }, async () => {
  const { app, compile, dir } = await project('Chapters', 'Thesis')
  const early: string[] = []
  pdfReady.on(dir, v => early.push(v))
  const whole = await compile()
  expect(early.length).toBeGreaterThan(1)
  expect(early.at(-1)).toBe(whole.pdfVersion)
  writeFileSync(join(dir, 'chapters/method.tex'), '\\chapter{Method}\\typeout{ONLY METHOD} See Chapter~\\ref{ch:background}.')
  const one = await compile('chapters/method')
  expect(one.status).toBe('ok')
  expect(one.log).toContain('ONLY METHOD')
  expect(one.log).not.toContain('(./chapters/background.tex')
  expect(one.issues.filter((i: { message: string }) => /undefined/.test(i.message))).toEqual([])
  expect((await compile()).log).toContain('(./chapters/background.tex')
  await app.close()
})
