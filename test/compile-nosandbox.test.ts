import { chmodSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { delimiter, join } from 'node:path'
import { expect, it } from 'vitest'
import { buildFolder } from '../server/compile.ts'
import { biberIsSafe, sandboxWorks } from '../server/sandbox.ts'
import { hasTex, project } from './compile.helper.ts'

// A bwrap that always fails stands in for a system without one.
const bin = join(process.env.UNDERPINE_TEST_HOME!, 'bin')
mkdirSync(bin)
writeFileSync(join(bin, 'bwrap'), '#!/bin/sh\nexit 1\n')
chmodSync(join(bin, 'bwrap'), 0o755)
process.env.PATH = bin + delimiter + process.env.PATH

it.skipIf(!hasTex)('still keeps documents in check without a sandbox', { timeout: 90_000 }, async () => {
  expect(await sandboxWorks()).toBe(false)
  const { app, call, compile, dir, at } = await project('Bare', 'Article')
  const local = await compile()
  if (await biberIsSafe()) expect(local.status).toBe('ok')

  let asked = 0
  const server = createServer((_, r) => { asked++; r.end() }).listen(0, '127.0.0.1')
  await new Promise(r => server.once('listening', r))
  const page = (body: string, head = '') => writeFileSync(join(dir, 'main.tex'), `\\documentclass{article}${head}\\begin{document}Hi ${body}\\end{document}`)
  page('\\nocite{*}\\printbibliography', `\\usepackage[backend=biber]{biblatex}\\addbibresource[location=remote]{http://127.0.0.1:${(server.address() as AddressInfo).port}/x.bib}`)
  const remote = await compile()
  expect(remote.issues).toContainEqual(expect.objectContaining({ message: expect.stringContaining('bibliography was left out') }))
  expect(asked).toBe(0)
  server.close()

  // Lua may write to the font cache, so that must belong to this project and hold no programs.
  await call('PUT', `${at}/config`, { mainFile: 'main.tex', engine: 'lualatex' })
  page('\\directlua{local f = io.open(os.getenv("TEXMFVAR").."/planted", "w") if f then f:write("x") f:close() end local g = io.open(os.getenv("PAR_GLOBAL_TMPDIR").."/planted", "w") if g then g:write("x") g:close() end}')
  await compile()
  expect(existsSync(join(process.env.UNDERPINE_CACHE!, 'biber/planted'))).toBe(false)
  expect(readdirSync(join(process.env.UNDERPINE_CACHE!)).sort()).toEqual(['biber', 'build'])
  expect(existsSync(join(buildFolder(dir, 'main.tex'), 'texmf-var'))).toBe(true)
  await app.close()
})
