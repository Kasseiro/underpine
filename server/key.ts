import { randomBytes, timingSafeEqual } from 'node:crypto'

/** The secret that keeps other accounts on this computer out. Each start has a new one. */
export const newKey = () => randomBytes(32).toString('base64url')

export function sameKey(a: string, b: string): boolean {
  const [x, y] = [Buffer.from(a), Buffer.from(b)]
  return x.length === y.length && timingSafeEqual(x, y)
}
