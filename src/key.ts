// The link from the terminal carries the key after the #, which browsers never send anywhere.
// Local storage belongs to this address and port alone, unlike a cookie, which every port would get.
const place = 'underpine.key'
const [, kind, secret] = /^#(key|pass)=([\w-]+)$/.exec(location.hash) ?? []
if (kind) history.replaceState(null, '', location.pathname)
/** A key from a link, until the server has accepted it. Any site can link here, and must not replace the real key. */
let given = kind === 'key' ? secret : undefined

/** The icon opens a link with a pass instead, which the server exchanges for the key once. */
export async function usePass() {
  if (kind !== 'pass') return
  const response = await fetch('/pass', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pass: secret }) }).catch(() => null)
  if (response?.ok) given = (await response.json()).key
}

export function keyWorks() {
  if (given) localStorage.setItem(place, given)
  given = undefined
}
/** Read each time, so an open tab carries on after a restart once the new link has been opened. */
export const keyHeader = () => ({ 'X-Underpine-Key': given ?? localStorage.getItem(place) ?? '' })
