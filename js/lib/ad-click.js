const clickIdKeys = ['gclid', 'gbraid', 'wbraid']
const clickIdPattern = /^[A-Za-z0-9_-]{8,256}$/

function clickIds(url) {
  const ids = new URLSearchParams()
  for (const key of clickIdKeys) {
    const values = url.searchParams.getAll(key)
    if (values.length === 1 && clickIdPattern.test(values[0])) ids.set(key, values[0])
  }
  return ids
}

// Used only for the Ads destination after advertising consent. Ignore unrelated
// query parameters and fragments, which can carry contact or itinerary details.
export function advertisingPageLocation(url) {
  const query = clickIds(url).toString()
  return `${url.origin}${url.pathname}${query ? `?${query}` : ''}`
}

function isInquiryPath(url) {
  if (/^(?:\/(?:sr|de|it|ru|tr))?\/contact-location\/?$/.test(url.pathname)) return true
  if (/^\/(?:belgrade-airport-car-rental|sr\/rent-a-car-aerodrom-beograd)\/?$/.test(url.pathname)) return true
  return /^\/(?:sr\/?)?$/.test(url.pathname) && (
    url.hash === '#contact' || url.hash === '#contact-message' || url.searchParams.get('pickup') === 'airport'
  )
}

// Keep the identifiers in an ordinary same-origin link to the inquiry flow. Do
// not save them, pass them to unrelated pages or decorate external links.
export function inquiryAdClickHref(href, currentUrl) {
  if (!href || href.trim().startsWith('#')) return null
  let destination
  try {
    destination = new URL(href, currentUrl)
  } catch {
    return null
  }
  if (destination.protocol !== currentUrl.protocol || destination.origin !== currentUrl.origin ||
      destination.username || destination.password || !isInquiryPath(destination)) return null

  const ids = clickIds(currentUrl)
  if (!ids.toString()) return null
  for (const key of clickIdKeys) destination.searchParams.delete(key)
  for (const [key, value] of ids) destination.searchParams.set(key, value)
  return `${destination.pathname}${destination.search}${destination.hash}`
}
