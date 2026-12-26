// The link from the terminal carries the key after the #, which browsers never send anywhere.
// Local storage belongs to this address and port alone, unlike a cookie, which every port would get.
const place = 'underpine.key'
const given = /^#key=([\w-]+)$/.exec(location.hash)?.[1]
if (given) {
  localStorage.setItem(place, given)
  history.replaceState(null, '', location.pathname)
}
/** Read each time, so an open tab carries on after a restart once the new link has been opened. */
export const keyHeader = () => ({ 'X-Underpine-Key': localStorage.getItem(place) ?? '' })
