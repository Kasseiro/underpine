import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { pdfReady } from '../server/compile.ts'
import { hasTex, project } from './compile.helper.ts'

it.skipIf(!hasTex)('compiles a document split into chapters', { timeout: 120_000 }, async () => {
  const { app, compile } = await project('Thesis', 'Thesis')
  const r = await compile()
  expect(r.issues.filter((i: { level: string }) => i.level !== 'layout')).toEqual([])
  expect(r.status).toBe('ok')
  await app.close()
})
it.skipIf(!hasTex)('stops an endless document', { timeout: 30_000 }, async () => {
  const { app, call, compile, at } = await project('Loop', 'Blank')
  writeFileSync(join(process.env.UNDERPINE_PROJECTS!, 'Loop/main.tex'), '\\documentclass{article}\\begin{document}\\def\\x{\\x}\\x\\end{document}')
  const compiling = compile()
  await new Promise(r => setTimeout(r, 1500))
  await call('POST', `${at}/stop`, { when: 'now' })
  expect((await compiling).status).toBe('stopped')
  await app.close()
})
it.skipIf(!hasTex)('gives way to a newer edit between passes and leaves nothing broken', { timeout: 60_000 }, async () => {
  const { app, call, compile, dir, at } = await project('Busy', 'Thesis')
  const shown = new Promise(r => pdfReady.once(dir, r))
  const compiling = compile()
  await new Promise(r => setTimeout(r, 400))
  await call('POST', `${at}/stop`, { when: 'after pass' })
  await shown
  expect((await compiling).status).toBe('stopped')
  const next = await compile()
  expect(next.status).toBe('ok')
  expect(next.issues.filter((i: { level: string }) => i.level !== 'layout')).toEqual([])
  await app.close()
})
