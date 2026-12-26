import { execFileSync, spawn } from 'node:child_process'
import { expect, it } from 'vitest'
import { confined, killAll, sandboxWorks } from '../server/sandbox.ts'

it.skipIf(!await sandboxWorks())('leaves nothing behind when a sandbox is ended while it starts', { timeout: 30_000 }, async () => {
  const home = process.env.UNDERPINE_TEST_HOME!
  const { file, args, env } = await confined(['sleep', '71.23'], { root: home, cache: `${home}/fonts`, writable: [] })
  const once = async (after: number) => {
    const child = spawn(file, args, { env, stdio: 'ignore', detached: true })
    const closed = new Promise(done => child.on('close', done))
    await new Promise(r => setTimeout(r, after))
    killAll(child)
    await closed
  }
  for (let i = 0; i < 50; i++) await Promise.all([0, 2, 4, 6, 8, 10].map(once))
  await new Promise(r => setTimeout(r, 200))
  const left = execFileSync('ps', ['-eo', 'args'], { encoding: 'utf8' }).split('\n').filter(line => line.startsWith('bwrap') && line.includes('71.23'))
  expect(left).toEqual([])
})
