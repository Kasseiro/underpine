import { rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { passDone } from '../server/compile.ts'
import type { Issue } from '../shared/types.ts'
import { compile as start, stopCompile } from '../server/compile.ts'
import { hasTex, project } from './compile.helper.ts'

it.skipIf(!hasTex)('shows the first pass early and compiles one chapter alone', { timeout: 90_000 }, async () => {
  const { app, compile, dir } = await project('Chapters', 'Thesis')
  const early: string[] = []
  const errors: string[] = []
  passDone.on(dir, (version, found) => { early.push(version!); errors.push(...(found ?? []).map((e: Issue) => `${e.file}:${e.line} ${e.message}`)) })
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
  // An error is known after the first pass already.
  expect(errors).toEqual([])
  writeFileSync(join(dir, 'chapters/method.tex'), '\\chapter{Method}\n\\nonsense')
  expect((await compile()).status).toBe('errors')
  expect(errors[0]).toBe('chapters/method.tex:2 Undefined command \\nonsense')
  // A chapter that is gone leaves the PDF as well, and is mentioned.
  rmSync(join(dir, 'chapters/method.tex'))
  expect((await compile()).issues).toContainEqual(expect.objectContaining({ message: 'The file chapters/method.tex was not found.' }))
  expect((await compile()).log).not.toContain('Run number')
  // Stop works from the first moment, also while the build files are being copied.
  for (const wait of [0, 4, 8, 12, 16, 20]) {
    writeFileSync(join(dir, 'chapters/introduction.tex'), `\\chapter{One} ${wait}`)
    const running = start(dir, { mainFile: 'main.tex', engine: 'pdflatex' }, { trusted: false })
    await new Promise(r => setTimeout(r, wait))
    await stopCompile(dir)
    expect((await running).status, `${wait} ms`).toBe('stopped')
  }
  await app.close()
})
