import { chmodSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { delimiter, join } from 'node:path'
import { expect, it } from 'vitest'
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

  // latexmk looks up files that the log names, and the document writes the log.
  for (const name of ['<`mkdir planted`>', 'x" | mkdir planted | "', 'x$(mkdir planted)']) {
    page('', `\\typeout{Package foo Info: Source file: ${name}}\\typeout{}\\typeout{No file ${name}.}\\typeout{}`)
    await compile()
    expect(existsSync(join(dir, 'planted'))).toBe(false)
  }
  writeFileSync(join(dir, 'pdflatex.fmt'), 'x')
  expect((await call('POST', `${at}/compile`, { chapter: null })).statusCode).toBe(400)
  rmSync(join(dir, 'pdflatex.fmt'))

  if (process.platform === 'win32') {
    writeFileSync(join(dir, 'kpsewhich'), 'MZ and so on')
    expect((await call('POST', `${at}/compile`, { chapter: null })).statusCode).toBe(400)
    rmSync(join(dir, 'kpsewhich'))
  }

  // Lua could write anywhere, so it does not run at all.
  await call('PUT', `${at}/config`, { mainFile: 'main.tex', engine: 'lualatex' })
  const mark = join(process.env.UNDERPINE_TEST_HOME!, 'planted')
  page(`\\directlua{local f = io.open("${mark}", "w") if f then f:write("x") f:close() end}`)
  expect((await call('POST', `${at}/compile`, { chapter: null })).statusCode).toBe(400)
  expect(existsSync(mark)).toBe(false)
  await app.close()
})
