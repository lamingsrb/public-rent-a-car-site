const conversionTarget = /^(AW-[0-9]+)\/[A-Za-z0-9_-]+$/

export function resolveAdsTargets({ rental, contact, phone }) {
  const rentalTarget = String(rental || '').trim()
  const id = rentalTarget.match(conversionTarget)?.[1] || ''
  const secondary = (input) => {
    const target = String(input || '').trim()
    return id && target !== rentalTarget && target.match(conversionTarget)?.[1] === id ? target : ''
  }
  const contactTarget = secondary(contact)
  const phoneTarget = secondary(phone)
  const duplicate = Boolean(contactTarget && contactTarget === phoneTarget)
  return {
    id,
    rental: id ? rentalTarget : '',
    contact: duplicate ? '' : contactTarget,
    phone: duplicate ? '' : phoneTarget,
  }
}
