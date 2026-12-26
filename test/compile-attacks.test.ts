import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { buildFolder } from '../server/compile.ts'
import { sandboxWorks } from '../server/sandbox.ts'
import { hasTex, project } from './compile.helper.ts'

const page = (body: string, head = '') => `\\documentclass{article}${head}\\begin{document}Hi ${body}\\end{document}`

it.skipIf(!hasTex)('does not run commands hidden in file names', { timeout: 60_000 }, async () => {
  const { app, call, compile, dir, at } = await project('Names', 'Blank')
  const mark = join(buildFolder(dir, 'main.tex'), 'tex', 'ran')
  const write = (name: string, text: string) => `\\immediate\\openout\\w="${name}"\\immediate\\write\\w{${text}}\\immediate\\closeout\\w`
  writeFileSync(join(dir, 'main.tex'), page(`${write('q.sh', `touch ${mark}`)}${write('a`sh q.sh`.idx', '')}\\typeout{Writing index file a\`sh q.sh\`.idx}${write('b`sh q.sh`.aux', '\\string\\bibdata{x}\\string\\bibstyle{plain}\\string\\citation{y}')}\\makeatletter\\@input{b\`sh q.sh\`.aux}`, '\\newwrite\\w'))
  await compile()
  expect(existsSync(mark)).toBe(false)
  writeFileSync(join(dir, 'main`touch x`.tex'), page(''))
  await call('PUT', `${at}/config`, { mainFile: 'main`touch x`.tex', engine: 'pdflatex' })
  expect((await call('POST', `${at}/compile`, { chapter: null })).statusCode).toBe(400)
  await app.close()
})

it.skipIf(!hasTex || !await sandboxWorks())('keeps documents away from the home folder, the network and the project files', { timeout: 90_000 }, async () => {
  const { app, call, compile, dir, at } = await project('Curious', 'Blank')
  let asked = 0
  const server = createServer((_, r) => { asked++; r.end('@misc{a, title={x}}') }).listen(0, '127.0.0.1')
  await new Promise(r => server.once('listening', r))
  const { port } = server.address() as AddressInfo
  // The secret sits in Underpine's own settings folder, which is hidden just like the home folder.
  mkdirSync(process.env.UNDERPINE_CONFIG!, { recursive: true })
  const secret = join(process.env.UNDERPINE_CONFIG!, 'secret.txt')
  writeFileSync(secret, 'SECRET')
  const seen = (path: string) => `\\IfFileExists{${path}}{\\typeout{SEEN ${path}}}{\\typeout{HIDDEN}}`
  writeFileSync(join(dir, 'main.tex'), page(`\\nocite{*}\\printbibliography ${seen(secret)}${seen(join(homedir(), '.bashrc'))}${seen(join(homedir(), '.profile'))}`, `\\usepackage[backend=biber]{biblatex}\\addbibresource[location=remote]{http://127.0.0.1:${port}/x.bib}`))
  const { log } = await compile()
  expect(log).toContain('HIDDEN')
  expect(log).not.toContain('SEEN')
  expect(asked).toBe(0)

  // Even a program started on purpose cannot leave the build folder. Lua is the closest TeX has to one.
  await call('PUT', `${at}/config`, { mainFile: 'main.tex', engine: 'lualatex' })
  writeFileSync(join(dir, 'keep.tex'), 'mine')
  writeFileSync(join(dir, 'main.tex'), page('\\directlua{local f = io.open("keep.tex", "w") if f then f:write("theirs") f:close() end}'))
  await compile()
  expect(readFileSync(join(dir, 'keep.tex'), 'utf8')).toBe('mine')

  // Neither can it leave programs behind for the next project that uses Biber.
  writeFileSync(join(dir, 'main.tex'), page('\\directlua{local f = io.open(os.getenv("PAR_GLOBAL_TMPDIR").."/planted", "w") if f then f:write("x") f:close() end}'))
  await compile()
  expect(existsSync(join(process.env.UNDERPINE_CACHE!, 'biber/planted'))).toBe(false)
  server.close()
  await app.close()
})
