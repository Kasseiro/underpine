import { randomBytes, timingSafeEqual } from 'node:crypto'

/** The secret that keeps other accounts on this computer out. Each start has a new one. */
export const newKey = () => randomBytes(32).toString('base64url')

export function sameKey(a: string, b: string): boolean {
  const [x, y] = [Buffer.from(a), Buffer.from(b)]
  return x.length === y.length && timingSafeEqual(x, y)
}

const passes = new Map<string, number>()
/** Stands in for the key where others may see it. It works once, and for a minute. */
export function newPass(): string {
  const pass = newKey()
  passes.set(pass, Date.now() + 60_000)
  return pass
}
export function usePass(pass: string): boolean {
  const until = passes.get(pass)
  passes.delete(pass)
  return !!until && Date.now() < until
}
