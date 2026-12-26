// The link from the terminal carries the key after the #, which browsers never send anywhere.
// Local storage belongs to this address and port alone, unlike a cookie, which every port would get.
const place = 'underpine.key'
/** A key from a link, until the server has accepted it. Any site can link here, and must not replace the real key. */
let given = /^#key=([\w-]+)$/.exec(location.hash)?.[1]
if (given) history.replaceState(null, '', location.pathname)

export function keyWorks() {
  if (given) localStorage.setItem(place, given)
  given = undefined
}
/** Read each time, so an open tab carries on after a restart once the new link has been opened. */
export const keyHeader = () => ({ 'X-Underpine-Key': given ?? localStorage.getItem(place) ?? '' })
