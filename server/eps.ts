import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { folders, HttpError, inTurn } from './files.ts'
import { confined, findProgram } from './sandbox.ts'

/** pdfLaTeX cannot read EPS. Converting once, when the picture is added, keeps it sharp and compiling fast. */
export const epsToPdf = (eps: Buffer) => inTurn('eps', () => convert(eps))
async function convert(eps: Buffer): Promise<Buffer | null> {
  // TeX Live for Windows brings Ghostscript under the last of these names.
  const programs = await Promise.all(['gs', 'gswin64c', 'rungs'].map(findProgram))
  const gs = programs.find(p => p)
  if (!gs) return null
  const folder = join(folders.cache, 'eps', randomUUID())
  await mkdir(folder, { recursive: true })
  try {
    await writeFile(join(folder, 'in.eps'), eps)
    // EPS files are programs, so they get the same sandbox as documents. Even without one, Ghostscript lets
    // them use its folder for temporary files, which therefore has to be their own.
    const limits = await findProgram('prlimit') ? ['prlimit', '--as=2000000000', '--fsize=200000000', '--'] : []
    const { file, args, env } = await confined([...limits, gs, '-q', '-dSAFER', '-dBATCH', '-dNOPAUSE', '-dEPSCrop', '-sDEVICE=pdfwrite', '-dCompatibilityLevel=1.5', '-sOutputFile=out.pdf', 'in.eps'], { root: folder, cache: join(folder, 'texmf-var'), writable: [folder] }, { TMPDIR: folder, TEMP: folder, TMP: folder })
    await promisify(execFile)(file, args, { cwd: folder, env, timeout: 30_000, killSignal: 'SIGKILL' })
    return await readFile(join(folder, 'out.pdf'))
  } catch {
    throw new HttpError(400, 'This EPS picture could not be read.')
  } finally { await rm(folder, { recursive: true, force: true }) }
}
