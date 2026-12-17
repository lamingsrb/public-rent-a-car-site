import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { renderFooterDetails } from '../footer-details.mjs'
import { AIRPORT, LOCALES } from './copy.mjs'
import { blogPaths } from '../blog/build.mjs'

const ROOT = fileURLToPath(new URL('../', import.meta.url))
const ENTRY = 'legacy/index.html'
const HEAD = '<template data-legacy-head></template>'
const BODY = '<template data-legacy-body></template>'
const GROUPS = ['hatchback', 'suv', 'sedan', 'van']
const LANGS = Object.keys(LOCALES)
const PHONE = '+38169693051'
const PHONE_DISPLAY = '+381 69 693051'
const EMAIL = 'booking@publicrentacar.rs'
const PATHS = { contact: 'contact-location/', terms: 'terms-and-conditions/', privacy: 'privacy-policy/' }
const airportPaths = new Set(Object.values(AIRPORT).map(page => page.path))
const SEARCH = {
  en: ['Search by model', 'No matching vehicles.'],
  sr: ['Pretražite po modelu', 'Nema vozila koja odgovaraju pretrazi.'],
  de: ['Nach Modell suchen', 'Keine passenden Fahrzeuge.'],
  it: ['Cerca per modello', 'Nessun veicolo trovato.'],
  ru: ['Поиск по модели', 'Подходящих автомобилей нет.'],
  tr: ['Modele göre arayın', 'Eşleşen araç bulunamadı.'],
}

const escape = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])
const withLang = (lang, route = '') => `/${lang === 'en' ? '' : `${lang}/`}${route}`
const link = (lang, name) => withLang(lang, PATHS[name] || name)
const fleetLink = lang => link(lang, 'cars/')
const categoryLink = (lang, category) => link(lang, `car-type/${category}/`)
const vehicleLink = (lang, vehicle) => link(lang, `cars/${vehicle.id}/`)
const languagesFor = page => page.kind === 'airport' ? Object.keys(AIRPORT) : LANGS
const correspondingPath = (page, lang) => page.kind === 'airport' ? AIRPORT[lang].path : withLang(lang, page.route)
const listRoutes = fleet => [{ kind: 'fleet', route: 'cars/' },
  ...GROUPS.map(group => ({ kind: 'category', group, route: `car-type/${group}/` })),
  ...fleet.vehicles.map(vehicle => ({ kind: 'vehicle', vehicle, route: `cars/${vehicle.id}/` })),
  ...Object.entries(PATHS).map(([kind, route]) => ({ kind, route }))]

function loadFleet() {
  return JSON.parse(readFileSync(resolve(ROOT, 'data/fleet.json'), 'utf8'))
}

function routes(fleet) {
  const pages = listRoutes(fleet)
  return LANGS.flatMap(lang => {
    const localPages = ['en', 'sr'].includes(lang) ? pages : [{ kind: 'home', route: '' }, ...pages]
    const localized = localPages.map(page => ({ ...page, lang, path: withLang(lang, page.route) }))
    if (AIRPORT[lang]) localized.push({ kind: 'airport', lang, path: AIRPORT[lang].path })
    return localized
  })
}

export function legacyPaths() {
  return routes(loadFleet()).map(page => page.path)
}

function name(vehicle) {
  return vehicle.id === 'polo-comfort' ? `${vehicle.brand} ${vehicle.name}` : vehicle.name
}

function quoteLink(lang, { vehicle, pickup, anchor = 'contact' } = {}) {
  const supported = lang === 'sr' ? 'sr' : 'en'
  const params = new URLSearchParams({ lang: supported })
  if (vehicle) params.set('car', vehicle.id)
  if (pickup) params.set('pickup', pickup)
  return escape(`/?${params}#${anchor}`)
}

function safeContractUrl(value, origin) {
  const href = String(value || '').trim()
  if (!href || /[\s\\\u0000-\u001f\u007f]/.test(href) || href.startsWith('//')) return ''
  try {
    if (/^https:\/\//i.test(href)) {
      const url = new URL(href)
      return url.username || url.password ? '' : url.href
    }
    if (!/^(?:\/?[a-z0-9._~-][a-z0-9._~/-]*)(?:[?#].*)?$/i.test(href)) return ''
    const url = new URL(href, origin)
    return url.pathname.startsWith('//') ? '' : url.pathname + url.search + url.hash
  } catch {
    return ''
  }
}

function image(vehicle, { detail = false, priority = false } = {}) {
  const photo = vehicle.photos?.[0]
  const media = (detail && photo) || vehicle.card
  const widths = media.widths
  const width = detail ? widths.at(-1) : widths[0]
  const imageUrl = `${media.base}-${width}.webp`
  const srcset = widths.length > 1
    ? ` srcset="${widths.map(size => `${media.base}-${size}.webp ${size}w`).join(', ')}" sizes="(min-width: 920px) 49vw, 100vw"`
    : ''
  return `<img src="${escape(imageUrl)}"${srcset} alt="${escape(name(vehicle))}" ${priority ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`
}

const PHOTO_COPY = {
  en: ['Illustrative photograph', 'Resized and branded plate'],
  sr: ['Ilustrativna fotografija', 'Prilagođena veličina i dodat logo na tablicu'],
  de: ['Beispielfoto', 'Bildgröße angepasst und Kennzeichen mit Logo versehen'],
  it: ['Fotografia illustrativa', 'Immagine ridimensionata con logo sulla targa'],
  ru: ['Иллюстративная фотография', 'Размер изменён, на номер добавлен логотип'],
  tr: ['Temsili fotoğraf', 'Boyut düzenlendi ve plakaya logo eklendi'],
}

function pageText(page) {
  const copy = LOCALES[page.lang]
  switch (page.kind) {
    case 'airport': return [AIRPORT[page.lang].title, AIRPORT[page.lang].description]
    case 'home': return [copy.homeTitle, copy.homeDescription]
    case 'fleet': return [copy.listTitle, copy.listDescription]
    case 'category': return [`${copy.groups[page.group]} · ${copy.listTitle}`, copy.categoryDescription]
    case 'vehicle': {
      const vehicle = page.vehicle
      const title = [name(vehicle), vehicle.year].filter(Boolean).join(' · ')
      return [title, `${title}. ${copy.groups[vehicle.category.key]}, ${copy.transmission[vehicle.transmission.key]}. ${copy.quoteNote}`]
    }
    default: return [copy[page.kind], copy[`${page.kind}Description`]]
  }
}

function metadata(page, origin, indexable) {
  const [heading, description] = pageText(page)
  const title = `${heading} | Public Rent a Car`
  const canonical = origin + page.path
  const alternate = lang => escape(origin + correspondingPath(page, lang))
  const vehicleImage = page.vehicle ? origin + `${page.vehicle.card.base}-${page.vehicle.card.widths[0]}.webp` : null
  const credit = page.vehicle?.card.credit
  const schema = page.kind === 'vehicle' ? {
    '@context': 'https://schema.org', '@type': 'Vehicle', name: name(page.vehicle), url: canonical,
    vehicleModelDate: String(page.vehicle.year), seatingCapacity: page.vehicle.seats,
    image: credit ? { '@type': 'ImageObject', contentUrl: vehicleImage, creditText: credit.author,
      creator: { '@type': 'Person', name: credit.author }, license: credit.license_url } : vehicleImage,
  } : { '@context': 'https://schema.org', '@type': 'WebPage', name: heading, description, url: canonical, inLanguage: LOCALES[page.lang].tag }
  const ogImage = vehicleImage || `${origin}/assets/img/og-image.jpg`
  return `<title>${escape(title)}</title>
  <meta name="description" content="${escape(description)}">
  ${indexable ? '' : '<meta name="robots" content="noindex, nofollow">'}
  <link rel="canonical" href="${escape(canonical)}">
  ${languagesFor(page).map(lang => `<link rel="alternate" hreflang="${LOCALES[lang].tag}" href="${alternate(lang)}">`).join('\n  ')}
  <link rel="alternate" hreflang="x-default" href="${alternate('en')}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Public Rent a Car">
  <meta property="og:title" content="${escape(title)}">
  <meta property="og:description" content="${escape(description)}">
  <meta property="og:url" content="${escape(canonical)}">
  <meta property="og:image" content="${escape(ogImage)}">
  <script type="application/ld+json">${JSON.stringify(schema).replace(/</g, '\\u003c')}</script>`
}

function pageHeader(page) {
  const { lang, kind } = page
  const copy = LOCALES[lang]
  const active = name => name === kind ? ' aria-current="page"' : ''
  return `<a class="skip" href="#catalog-main">${copy.skip}</a>
  <header class="catalog-header"><div class="catalog-header__inner wrap">
    <a class="catalog-brand" href="${withLang(lang)}"><img src="/favicon.svg" width="22" height="22" alt="">Public Rent a Car</a>
    <nav class="catalog-nav" aria-label="${copy.nav}">
      <a href="${fleetLink(lang)}"${active('fleet')}>${copy.fleet}</a>
      <a href="${link(lang, 'contact')}"${active('contact')}>${copy.contact}</a>
      <a href="${link(lang, 'terms')}"${active('terms')}>${copy.terms}</a>
      <a href="${link(lang, 'blog/')}">${copy.blog}</a>
    </nav>
    <div class="catalog-languages" role="group" aria-label="${copy.language}">
      ${languagesFor(page).map(code => `<a href="${correspondingPath(page, code)}" aria-label="${LOCALES[code].label}" hreflang="${LOCALES[code].tag}" lang="${LOCALES[code].tag}"${code === lang ? ' aria-current="page"' : ''}>${code.toUpperCase()}</a>`).join('')}
    </div>
  </div></header>`
}

function pageFooter(lang) {
  const copy = LOCALES[lang]
  return `<footer class="catalog-footer">
    <div class="catalog-footer__inner wrap">
      <a class="catalog-brand" href="${withLang(lang)}">Public Rent a Car</a>
      <nav class="catalog-nav" aria-label="${copy.nav}">
        <a href="${link(lang, 'privacy')}">${copy.privacy}</a><a href="${link(lang, 'terms')}">${copy.terms}</a><a href="${link(lang, 'blog/')}">${copy.blog}</a>
      </nav>
      <a class="catalog-phone" href="tel:${PHONE}">${PHONE_DISPLAY}</a>
    </div>
    <div class="site-footer-extra wrap">${renderFooterDetails(lang)}</div>
  </footer>`
}

// Link existing, relevant copy only when the guide exists in this language.
// If the article or phrasing changes, keep the original text and omit the link.
function guideLink(page, slug, text, phrase = text) {
  const path = link(page.lang, `blog/${slug}/`)
  const copy = escape(text)
  if (!page.blog.has(path) || !phrase) return copy
  return copy.replace(escape(phrase), label => `<a href="${path}">${label}</a>`)
}

const comparisonText = {
  en: ['compare specifications', 'Compare vehicles'],
  sr: ['uporedite specifikacije vozila', 'Uporedite vozila'],
  de: ['Vergleichen Sie Fahrzeuge', 'Vergleichen Sie Fahrzeuge'],
  it: ['Confronta i veicoli', 'Confronta i veicoli'],
  ru: ['Сравните характеристики автомобилей', 'Сравните автомобили'],
  tr: ['Araçların özelliklerini karşılaştırın', 'Araçları karşılaştırın'],
}

function lead(title, description, page) {
  const content = page
    ? guideLink(page, 'choose-belgrade-rental-car', description, comparisonText[page.lang]?.[page.group ? 1 : 0] || '')
    : escape(description || '')
  return `<header class="catalog-lead"><h1>${escape(title)}</h1>${content ? `<p class="lead">${content}</p>` : ''}</header>`
}

function categoryNav(lang, active) {
  const copy = LOCALES[lang]
  return `<nav class="catalog-categories" aria-label="${copy.fleet}">
    <a href="${fleetLink(lang)}"${active ? '' : ' aria-current="page"'}>${copy.all}</a>
    ${GROUPS.map(group => `<a href="${categoryLink(lang, group)}"${group === active ? ' aria-current="page"' : ''}>${copy.groups[group]}</a>`).join('')}
  </nav>`
}

function card(lang, vehicle, index) {
  const copy = LOCALES[lang]
  const identifier = [vehicle.brand, vehicle.name, vehicle.model, vehicle.year].join(' ')
  return `<article class="catalog-card" data-catalog-model="${escape(identifier)}"><a href="${vehicleLink(lang, vehicle)}" aria-labelledby="car-${vehicle.id} model-${vehicle.id}">
    <div class="catalog-card__image">${image(vehicle, { priority: index === 0 })}</div>
    <div class="catalog-card__content">
      <p class="catalog-meta" id="model-${vehicle.id}">${copy.groups[vehicle.category.key]} · ${vehicle.year}</p>
      <h2 id="car-${vehicle.id}">${escape(name(vehicle))}</h2>
      <p>${copy.transmission[vehicle.transmission.key]} · ${vehicle.seats} ${copy.spec.seats.toLocaleLowerCase(lang)}</p>
      ${vehicle.card.credit ? `<p class="catalog-photo-credit">${escape(PHOTO_COPY[lang][0])} · ${escape(vehicle.card.credit.author)} · ${escape(vehicle.card.credit.license)}</p>` : ''}
      <span aria-hidden="true" class="catalog-card__more">${copy.details} ↗</span>
    </div>
  </a></article>`
}

function callAction(lang) {
  const label = { en: 'Call us', sr: 'Pozovite nas', de: 'Anrufen', it: 'Chiama', ru: 'Позвонить', tr: 'Ara' }[lang]
  return `<a class="catalog-call" href="tel:${PHONE}"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M5 3h4l2 5-3 2c1.4 3 3.1 4.7 6 6l2-3 5 2v4c0 1.1-.9 2-2 2C10 21 3 14 3 5c0-1.1.9-2 2-2Z"/></svg>${label}</a>`
}

function fleetPage(page, fleet) {
  const { lang, group } = page
  const [title, description] = pageText(page)
  const vehicles = group ? fleet.vehicles.filter(vehicle => vehicle.category.key === group) : fleet.vehicles
  const [search, empty] = SEARCH[lang]
  return `${lead(title, description, page)}
    <nav class="catalog-actions catalog-actions--home" aria-label="${LOCALES[lang].contact}">
      <a class="btn btn--ink" href="${quoteLink(lang)}">${LOCALES[lang].quote} <span aria-hidden="true">↗</span></a>
      ${callAction(lang)}
    </nav>
    ${categoryNav(lang, group)}
    <label class="catalog-search" hidden data-catalog-search>${search}<input type="search" autocomplete="off" data-catalog-query></label>
    <p class="catalog-empty" role="status" hidden data-catalog-empty>${empty}</p>
    <div class="catalog-grid">${vehicles.map((vehicle, index) => card(lang, vehicle, index)).join('')}</div>`
}

function vehiclePage(page) {
  const { lang, vehicle } = page
  const copy = LOCALES[lang]
  const [title] = pageText(page)
  const rows = {
    year: vehicle.year, transmission: copy.transmission[vehicle.transmission.key], fuel: copy.fuel[vehicle.fuel?.key],
    seats: vehicle.seats, doors: vehicle.doors, trunk: vehicle.trunk_l ? `${vehicle.trunk_l} L` : vehicle.trunk_raw,
    power: vehicle.kw ? `${vehicle.kw} kW` : undefined,
  }
  const amount = new Intl.NumberFormat(copy.tag, { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(vehicle.price_from_eur)
  const description = vehicle.description?.[lang]
  const credit = vehicle.card.credit
  return `<a class="catalog-back" href="${categoryLink(lang, vehicle.category.key)}">‹ ${copy.groups[vehicle.category.key]}</a>
    ${lead(title, description)}
    <div class="catalog-vehicle">
      ${credit ? `<figure class="catalog-credited-photo"><div class="catalog-vehicle__image">${image(vehicle, { detail: true, priority: true })}</div>
      <figcaption class="catalog-photo-credit">${escape(PHOTO_COPY[lang][0])} · <a href="${escape(credit.source)}">${escape(credit.author)}</a> · <a href="${escape(credit.license_url)}">${escape(credit.license)}</a> · ${escape(PHOTO_COPY[lang][1])}</figcaption></figure>`
        : `<div class="catalog-vehicle__image">${image(vehicle, { detail: true, priority: true })}</div>`}
      <div class="catalog-vehicle__summary">
        <dl class="catalog-specs">${Object.entries(rows).filter(([, value]) => value != null && value !== '').map(([key, value]) => `<div><dt>${copy.spec[key]}</dt><dd>${escape(value)}</dd></div>`).join('')}</dl>
        ${vehicle.price_from_eur == null ? '' : `<p class="catalog-price"><strong>${escape(amount)}</strong> ${guideLink(page, 'belgrade-car-rental-total-price', copy.price)}</p>`}
        <p>${copy.quoteNote}</p>
        <a class="btn btn--ink" href="${quoteLink(lang, { vehicle })}">${copy.quote} <span aria-hidden="true">↗</span></a>
      </div>
    </div>`
}

function contactPage(page) {
  const { lang } = page
  const copy = LOCALES[lang]
  const [title, description] = pageText(page)
  const map = query => `https://www.google.com/maps/search/?api=1&amp;query=${encodeURIComponent(query)}`
  return `${lead(title, description)}
    <div class="catalog-text">
      <div class="catalog-contact"><a href="tel:${PHONE}">${PHONE_DISPLAY}</a><a href="mailto:${EMAIL}">${EMAIL}</a></div>
      <section><h2>${copy.locations}</h2><ul>
        <li>${AIRPORT[lang] ? `<a href="${AIRPORT[lang].path}">${copy.airport}</a>` : guideLink(page, 'belgrade-airport-car-rental-pickup', copy.airport)} · <a href="${map('Belgrade Nikola Tesla Airport')}">${copy.maps}</a></li>
        <li>${copy.milos} · <a href="${map('Kneza Milosa 14 Belgrade')}">${copy.maps}</a></li>
        <li>${copy.dobracina} · <a href="${map('Dobračina 59, Beograd')}">${copy.maps}</a></li>
      </ul><p>${guideLink(page, 'belgrade-airport-vs-city-centre-pickup', copy.locationNote, { en: 'meeting point', sr: 'mesto preuzimanja' }[lang] || '')}</p></section>
      <div class="catalog-actions"><a class="btn btn--ink" href="${quoteLink(lang)}">${copy.quote} <span aria-hidden="true">↗</span></a><a href="${quoteLink(lang, { anchor: 'contact-message' })}">${copy.message} <span aria-hidden="true">↗</span></a></div>
    </div>`
}

function policyPage(page, _fleet, contractUrl) {
  const { lang, kind } = page
  const copy = LOCALES[lang]
  const [title, description] = pageText(page)
  return `${lead(title, description)}<div class="catalog-text">
    ${copy[`${kind}Sections`].map(([heading, paragraph]) => `<section><h2>${escape(heading)}</h2><p>${escape(paragraph)}</p></section>`).join('')}
    <div class="catalog-actions">
      ${kind === 'terms' && contractUrl ? `<a class="btn btn--ink" href="${escape(contractUrl)}">${copy.contract}</a>` : ''}
      <a href="${link(lang, 'contact')}">${copy.contact} <span aria-hidden="true">↗</span></a>
    </div>
  </div>`
}

function airportPage({ lang }) {
  const copy = LOCALES[lang]
  const airport = AIRPORT[lang]
  return `${lead(airport.title, airport.description)}
    <div class="catalog-text">
      <div class="catalog-actions">
        <a class="btn btn--ink" href="${quoteLink(lang, { pickup: 'airport' })}">${copy.quote} <span aria-hidden="true">↗</span></a>
        ${callAction(lang)}
        <a href="${fleetLink(lang)}">${copy.fleet} <span aria-hidden="true">↗</span></a>
      </div>
      ${airport.sections.map(([heading, paragraph]) => `<section><h2>${escape(heading)}</h2><p>${escape(paragraph)}</p></section>`).join('')}
      <div class="catalog-actions"><a href="${airport.guide}">${airport.guideLabel} <span aria-hidden="true">↗</span></a></div>
    </div>`
}

function homepage(page, fleet) {
  const { lang } = page
  const copy = LOCALES[lang]
  const [title, description] = pageText(page)
  const featured = ['skoda-karoq', 'toyota-yaris', 'mercedes-v'].map(id => fleet.vehicles.find(vehicle => vehicle.id === id)).filter(Boolean)
  return `${lead(title, description)}
    <div class="catalog-actions catalog-actions--home"><a class="btn btn--ink" href="${fleetLink(lang)}">${copy.all} <span aria-hidden="true">↗</span></a><a href="${link(lang, 'contact')}">${copy.contact} <span aria-hidden="true">↗</span></a></div>
    <div class="catalog-grid">${featured.map((vehicle, index) => card(lang, vehicle, index)).join('')}</div>`
}

function render(template, page, fleet, origin, indexable, contractUrl, blog) {
  if (!template.includes(HEAD) || !template.includes(BODY)) throw new Error('Missing catalog HTML template markers.')
  const sections = { home: homepage, fleet: fleetPage, category: fleetPage, vehicle: vehiclePage, contact: contactPage, terms: policyPage, privacy: policyPage, airport: airportPage }
  const main = `<main id="catalog-main" class="wrap catalog-main" tabindex="-1">${sections[page.kind]({ ...page, blog }, fleet, contractUrl)}</main>`
  return template.replace('<html lang="en">', `<html lang="${LOCALES[page.lang].tag}">`)
    .replace(HEAD, () => metadata(page, origin, indexable)).replace(BODY, () => `${pageHeader(page)}${main}${pageFooter(page.lang)}`)
}

export function legacyPagePlugin({ origin = new URL(process.env.SITE_URL || 'https://publicrentacar.rs').origin, indexable = process.env.SITE_INDEXABLE === 'true', termsPdfUrl = process.env.TERMS_PDF_URL } = {}) {
  const contractUrl = safeContractUrl(termsPdfUrl, origin)
  return {
    name: 'prc-catalog-pages',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const pathname = new URL(req.url, 'http://localhost').pathname.replace(/\/index\.html$/, '/').replace(/\/?$/, '/')
        const standardRoute = /^\/(?:(?:sr|de|it|ru|tr)(?:\/|$))?(?:cars\/|car-type\/|contact-location\/|terms-and-conditions\/|privacy-policy\/|$)/.test(pathname)
        if ((!standardRoute && !airportPaths.has(pathname)) || !['GET', 'HEAD'].includes(req.method)) return next()
        try {
          const fleet = loadFleet()
          const page = routes(fleet).find(item => item.path === pathname)
          if (!page) return next()
          const html = render(readFileSync(resolve(ROOT, ENTRY), 'utf8'), page, fleet, origin, false, contractUrl, new Set(blogPaths()))
          const transformed = await server.transformIndexHtml(`/${ENTRY}`, html, req.url)
          res.setHeader('Content-Type', 'text/html; charset=utf-8')
          res.end(req.method === 'HEAD' ? undefined : transformed)
        } catch (error) {
          next(error)
        }
      })
    },
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const builtEntry = bundle[ENTRY]
        if (builtEntry?.type !== 'asset') this.error(`Missing Vite catalog HTML entry: ${ENTRY}`)
        const template = builtEntry.source.toString()
        const fleet = loadFleet()
        const blog = new Set(blogPaths())
        delete bundle[ENTRY]
        for (const page of routes(fleet)) {
          this.emitFile({ type: 'asset', fileName: `${page.path.slice(1)}index.html`, source: render(template, page, fleet, origin, indexable, contractUrl, blog) })
        }
      },
    },
  }
}
