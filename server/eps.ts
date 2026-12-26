import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { folders, HttpError } from './files.ts'
import { confined, findProgram } from './sandbox.ts'

/** pdfLaTeX cannot read EPS. Converting once, when the picture is added, keeps it sharp and compiling fast. */
export async function epsToPdf(eps: Buffer): Promise<Buffer | null> {
  if (!await findProgram('gs')) return null
  const folder = join(folders.cache, 'eps', randomUUID())
  await mkdir(folder, { recursive: true })
  try {
    await writeFile(join(folder, 'in.eps'), eps)
    // EPS files are programs, so they get the same sandbox as documents.
    const { file, args, env } = await confined(['gs', '-q', '-dSAFER', '-dBATCH', '-dNOPAUSE', '-dEPSCrop', '-sDEVICE=pdfwrite', '-dCompatibilityLevel=1.5', '-sOutputFile=out.pdf', 'in.eps'], { root: folder, cache: join(folder, 'texmf-var'), writable: [folder] })
    await promisify(execFile)(file, args, { cwd: folder, env, timeout: 30_000, killSignal: 'SIGKILL' })
    return await readFile(join(folder, 'out.pdf'))
  } catch {
    throw new HttpError(400, 'This EPS picture could not be read.')
  } finally { await rm(folder, { recursive: true, force: true }) }
}
