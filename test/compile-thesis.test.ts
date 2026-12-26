import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { hasTex, project } from './compile.helper.ts'

it.skipIf(!hasTex)('compiles a document split into chapters', { timeout: 120_000 }, async () => {
  const { app, call, at } = await project('Thesis', 'Thesis')
  const r = (await call('POST', `${at}/compile`)).json()
  expect(r.issues.filter((i: { level: string }) => i.level === 'error')).toEqual([])
  expect(r.status).toBe('ok')
  await app.close()
})
it.skipIf(!hasTex)('stops an endless document', { timeout: 30_000 }, async () => {
  const { app, call, at } = await project('Loop', 'Blank')
  writeFileSync(join(process.env.UNDERPINE_PROJECTS!, 'Loop/main.tex'), '\\documentclass{article}\\begin{document}\\def\\x{\\x}\\x\\end{document}')
  const compiling = call('POST', `${at}/compile`)
  await new Promise(r => setTimeout(r, 1500))
  await call('POST', `${at}/stop`)
  expect((await compiling).json().status).toBe('stopped')
  await app.close()
})
