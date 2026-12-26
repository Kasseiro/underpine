import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { folders, listTemplates } from '../server/files.ts'
import type { Template } from '../shared/types.ts'
import { project } from './compile.helper.ts'

const own = join(process.env.UNDERPINE_CONFIG!, 'templates')
const pictures = join(import.meta.dirname, '../public/templates')

it('describes and shows every built-in template', async () => {
  const list = await listTemplates()
  const names = list.map(t => t.name).sort()
  expect(names).toEqual(readdirSync(folders.builtinTemplates, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name).sort())
  expect(names).toEqual(expect.arrayContaining(['Article', 'Blank', 'Presentation', 'Thesis']))
  for (const t of list) expect(t.description, t.name).toMatch(/^[A-Z].{10,60}[^.]$/)
  expect(readdirSync(pictures).sort()).toEqual(names.map(n => `${n}.jpg`).sort())
  for (const f of readdirSync(pictures)) expect(statSync(join(pictures, f)).size, f).toBeLessThan(30_000)
})
it('defines every reference it cites', () => {
  for (const name of readdirSync(folders.builtinTemplates)) {
    const bib = join(folders.builtinTemplates, name, 'references.bib')
    if (!statSync(bib, { throwIfNoEntry: false })) continue
    const keys = [...readFileSync(bib, 'utf8').matchAll(/^@\w+\{([^,]+),/gm)].map(m => m[1])
    const files = readdirSync(join(folders.builtinTemplates, name), { recursive: true }).map(String).filter(f => f.endsWith('.tex'))
    const text = files.map(f => readFileSync(join(folders.builtinTemplates, name, f), 'utf8')).join('\n')
    for (const key of keys) expect(text, `${name}: ${key}`).toContain(key)
  }
})
it('lets the user add templates and replace built-in ones', async () => {
  for (const [name, text] of [['My notes', 'mine'], ['Essay', 'my essay']]) {
    mkdirSync(join(own, name), { recursive: true })
    writeFileSync(join(own, name, 'main.tex'), text)
  }
  writeFileSync(join(own, 'stray.txt'), '')
  const { app, call, dir } = await project('From mine', 'Essay')
  const { templates } = (await call('GET', '/api/status')).json() as { templates: Template[] }
  expect(templates.slice(0, 2)).toEqual([{ name: 'Essay' }, { name: 'My notes' }])
  expect(templates.filter(t => t.name === 'Essay')).toHaveLength(1)
  expect(templates.find(t => t.name === 'Article')?.description).toBeTruthy()
  expect(readdirSync(dir)).toEqual(['main.tex'])
  expect(readFileSync(join(dir, 'main.tex'), 'utf8')).toBe('my essay')
  await app.close()
})
