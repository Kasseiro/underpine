import { expect, it } from 'vitest'
import { listTemplates } from '../server/files.ts'
import { hasTex, project } from './compile.helper.ts'

/** Compiles every third built-in template, so that three test files can share the work. */
export async function compileTemplates(part: 0 | 1 | 2) {
  const names = (await listTemplates()).map(t => t.name).filter((_, i) => i % 3 === part)
  it.skipIf(!hasTex).each(names)('compiles the template %s cleanly', { timeout: 120_000 }, async name => {
    const { app, compile } = await project(name, name)
    const { status, issues, pdfVersion } = await compile()
    expect(issues.filter((i: { level: string }) => i.level !== 'layout')).toEqual([])
    expect({ status, pdfVersion }).toEqual({ status: 'ok', pdfVersion: expect.any(String) })
    await app.close()
  })
}
