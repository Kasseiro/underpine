import { Worker } from 'node:worker_threads'

/**
 * Whether two PDFs have the same contents. This reads files made by documents we do not trust, so
 * it runs in a thread of its own with limits, and anything unusual counts as different.
 */
export function comparePdfs(a: string, b: string): Promise<boolean> {
  return new Promise(done => {
    const worker = new Worker(new URL('./pdfContents.ts', import.meta.url), { workerData: [a, b], resourceLimits: { maxOldGenerationSizeMb: 512 } })
    const finish = (same: boolean) => { clearTimeout(timer); done(same); void worker.terminate() }
    const timer = setTimeout(() => finish(false), 10_000)
    worker.on('message', same => finish(same === true))
    worker.on('error', () => finish(false))
    worker.on('exit', () => finish(false))
  })
}
