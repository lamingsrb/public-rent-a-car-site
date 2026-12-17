import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { renderFooterDetails } from '../footer-details.mjs'
import { AIRPORT, LOCALES } from '../legacy/copy.mjs'

const ROOT = fileURLToPath(new URL('../', import.meta.url))
const LANGS = Object.keys(LOCALES)
const REQUIRED_LANGS = ['en', 'sr']
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const DATE = /^\d{4}-\d{2}-\d{2}$/
const IMAGE = /^\/assets\/img\/(?:fleet\/[a-z0-9-]+\/(?:\d{2}|card|cut)-\d+|blog\/[a-z0-9]+(?:-[a-z0-9]+)*)\.webp$/
const HEAD = '<template data-blog-head></template>'
const BODY = '<template data-blog-body></template>'

const COPY = {
  en: {
    listingTitle: 'Car rental in Belgrade', listingDescription: 'Guides to renting a car, picking it up and planning your time in Belgrade',
    noPosts: 'There are no published articles yet', read: 'Read the guide', back: 'All articles',
    sources: 'Sources', quote: 'Ask for a quote', contact: 'Contact',
    compareFleet: 'Compare rental cars', terms: 'Read the rental terms',
    rentalLinks: 'Rental information', related: 'More car rental tips',
    contents: 'In this guide', updated: 'Updated',
  },
  sr: {
    listingTitle: 'Iznajmljivanje vozila u Beogradu', listingDescription: 'Vodiči za iznajmljivanje i preuzimanje vozila i planiranje boravka u Beogradu',
    noPosts: 'Još nema objavljenih članaka', read: 'Pročitajte vodič', back: 'Svi članci',
    sources: 'Izvori', quote: 'Zatražite ponudu', contact: 'Kontakt',
    compareFleet: 'Uporedite vozila za najam', terms: 'Pročitajte uslove najma',
    rentalLinks: 'Informacije o najmu', related: 'Još saveta za najam automobila',
    contents: 'U ovom vodiču', updated: 'Ažurirano',
  },
  de: {
    listingTitle: 'Mietwagen in Belgrad', listingDescription: 'Ratgeber zur Mietwagenbuchung, zur Abholung und zur Reiseplanung in Belgrad',
    noPosts: 'Bisher wurden keine Artikel veröffentlicht', read: 'Ratgeber lesen', back: 'Alle Artikel',
    sources: 'Quellen', contact: 'Kontakt', compareFleet: 'Mietwagen vergleichen', terms: 'Mietbedingungen lesen',
    rentalLinks: 'Informationen zur Anmietung', related: 'Weitere Tipps zur Automiete',
    contents: 'In diesem Ratgeber', updated: 'Aktualisiert',
  },
  it: {
    listingTitle: 'Noleggio auto a Belgrado', listingDescription: 'Guide per noleggiare e ritirare un’auto e pianificare il soggiorno a Belgrado',
    noPosts: 'Non ci sono ancora articoli pubblicati', read: 'Leggi la guida', back: 'Tutti gli articoli',
    sources: 'Fonti', contact: 'Contatti', compareFleet: 'Confronta le auto a noleggio', terms: 'Leggi le condizioni di noleggio',
    rentalLinks: 'Informazioni sul noleggio', related: 'Altri consigli sul noleggio auto',
    contents: 'In questa guida', updated: 'Aggiornato',
  },
  ru: {
    listingTitle: 'Аренда авто в Белграде', listingDescription: 'Советы по бронированию и получению автомобиля, а также по планированию поездки в Белград',
    noPosts: 'Статьи пока не опубликованы', read: 'Читать статью', back: 'Все статьи',
    sources: 'Источники', contact: 'Контакты', compareFleet: 'Сравнить автомобили', terms: 'Читать условия аренды',
    rentalLinks: 'Информация об аренде', related: 'Ещё советы по аренде автомобиля',
    contents: 'В этой статье', updated: 'Обновлено',
  },
  tr: {
    listingTitle: 'Belgrad’da araç kiralama', listingDescription: 'Belgrad’da araç kiralama, aracı teslim alma ve seyahat planlama rehberleri',
    noPosts: 'Henüz yayımlanmış yazı yok', read: 'Rehberi okuyun', back: 'Tüm yazılar',
    sources: 'Kaynaklar', contact: 'İletişim', compareFleet: 'Kiralık araçları karşılaştırın', terms: 'Kiralama koşullarını okuyun',
    rentalLinks: 'Kiralama bilgileri', related: 'Araç kiralama için diğer ipuçları',
    contents: 'Bu rehberde', updated: 'Güncellendi',
  },
}

const blogCopy = lang => ({ ...LOCALES[lang], ...COPY[lang] })
const postLanguages = post => post ? LANGS.filter(lang => Object.hasOwn(post, lang)) : LANGS
const listingLanguages = posts => LANGS.filter(lang => posts.some(post => Object.hasOwn(post, lang)))

const text = value => typeof value === 'string' && value.trim().length > 0
const escape = value => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])

function isDate(value) {
  if (typeof value !== 'string' || !DATE.test(value)) return false
  const date = new Date(value)
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value
}

function isSource(source) {
  if (!text(source?.label) || !text(source?.url)) return false
  try {
    const url = new URL(source.url)
    return url.protocol === 'https:' && !url.username && !url.password
  } catch {
    return false
  }
}

function isArticle(article) {
  return text(article?.title) && text(article.description) && text(article.imageAlt) &&
    Array.isArray(article.sections) && article.sections.length > 0 && article.sections.every(section =>
      section && (section.heading === undefined || text(section.heading)) &&
      Array.isArray(section.paragraphs) && section.paragraphs.length > 0 && section.paragraphs.every(text)) &&
    (article.sources === undefined || (Array.isArray(article.sources) && article.sources.every(isSource)))
}

export function readBlogPosts(root = ROOT) {
  const directory = resolve(root, 'blog/posts')
  if (!existsSync(directory)) return []
  return readdirSync(directory, { withFileTypes: true })
    .filter(file => file.isFile() && file.name.endsWith('.json'))
    .map(file => {
      const slug = file.name.slice(0, -5)
      const path = resolve(directory, file.name)
      const post = JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''))
      if (!post || !SLUG.test(slug) || (post.slug !== undefined && post.slug !== slug) ||
          !isDate(post.publishedAt) || (post.updatedAt !== undefined && (!isDate(post.updatedAt) || post.updatedAt < post.publishedAt)) ||
          typeof post.image !== 'string' || !IMAGE.test(post.image) || !existsSync(resolve(root, `public${post.image}`)) ||
          !REQUIRED_LANGS.every(lang => Object.hasOwn(post, lang)) ||
          !postLanguages(post).every(lang => isArticle(post[lang]))) {
        throw new Error(`Invalid blog post at blog/posts/${file.name}. See blog/README.md.`)
      }
      return { ...post, slug }
    })
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt) || a.slug.localeCompare(b.slug))
}

function localePath(lang, route = '') {
  return `/${lang === 'en' ? '' : `${lang}/`}${route}`
}

function pagePath(lang, slug) {
  const listing = localePath(lang, 'blog/')
  return slug ? `${listing}${slug}/` : listing
}

export function blogDates(posts = readBlogPosts()) {
  // Use editorial dates, never the build clock. A translation only affects its own listing.
  const dates = new Map()
  for (const post of posts) {
    const modified = post.updatedAt || post.publishedAt
    for (const lang of postLanguages(post)) {
      const listing = pagePath(lang)
      dates.set(pagePath(lang, post.slug), modified)
      if (!dates.has(listing) || dates.get(listing) < modified) dates.set(listing, modified)
    }
  }
  return dates
}

export function blogPaths(posts = readBlogPosts()) {
  return [...blogDates(posts).keys()]
}

function displayDate(date, lang) {
  return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : LOCALES[lang].tag, {
    dateStyle: 'long', timeZone: 'UTC',
  }).format(new Date(date))
}

function head({ lang, post, posts, populatedListings, origin, indexable }) {
  const copy = blogCopy(lang)
  const article = post?.[lang]
  const page = origin + pagePath(lang, post?.slug)
  const title = `${article?.title || `${copy.blog} · ${copy.listingTitle}`} | Public Rent a Car`
  const description = article?.description || copy.listingDescription
  const image = origin + (post?.image || '/assets/img/og-image.jpg')
  const organization = { '@type': 'Organization', '@id': `${origin}/#organization`, name: 'Public Rent a Car', url: origin }
  const collection = origin + pagePath(lang)
  const structuredData = post ? {
    '@context': 'https://schema.org', '@type': 'BlogPosting', headline: article.title, description, image,
    '@id': `${page}#article`, url: page, isPartOf: { '@type': 'Blog', '@id': collection },
    datePublished: post.publishedAt, dateModified: post.updatedAt || post.publishedAt, inLanguage: LOCALES[lang].tag,
    mainEntityOfPage: page, author: organization, publisher: organization,
  } : {
    '@context': 'https://schema.org', '@type': 'Blog', '@id': collection, name: title, description, url: page,
    inLanguage: LOCALES[lang].tag, publisher: organization,
    blogPost: posts.map(entry => ({ '@type': 'BlogPosting', headline: entry[lang].title, url: origin + pagePath(lang, entry.slug) })),
  }
  const alternates = post ? postLanguages(post) : populatedListings.includes(lang) ? populatedListings : []
  const alternate = code => escape(origin + pagePath(code, post?.slug))
  return `
  <title>${escape(title)}</title>
  <meta name="description" content="${escape(description)}">
  ${indexable && alternates.length ? '' : '<meta name="robots" content="noindex, nofollow">'}
  <link rel="canonical" href="${escape(page)}">
  ${alternates.map(code => `<link rel="alternate" hreflang="${LOCALES[code].tag}" href="${alternate(code)}">`).join('\n  ')}
  ${alternates.length ? `<link rel="alternate" hreflang="x-default" href="${alternate('en')}">` : ''}
  <meta property="og:type" content="${post ? 'article' : 'website'}">
  <meta property="og:site_name" content="Public Rent a Car">
  <meta property="og:title" content="${escape(title)}">
  <meta property="og:description" content="${escape(description)}">
  <meta property="og:url" content="${escape(page)}">
  <meta property="og:image" content="${escape(image)}">
  ${article ? `<meta property="og:image:alt" content="${escape(article.imageAlt)}">` : ''}
  <meta name="twitter:card" content="summary_large_image">
  <script type="application/ld+json">${JSON.stringify(structuredData).replace(/</g, '\\u003c')}</script>`
}

function photo(post, lang, priority) {
  return `<img src="${escape(post.image)}" alt="${escape(post[lang].imageAlt)}" ${priority ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`
}

function time(date, lang) {
  return `<time datetime="${date}">${displayDate(date, lang)}</time>`
}

const aboutAirport = post => /(?:^|-)airport(?:-|$)/.test(post.slug)

function rentalLinks(lang, post) {
  const copy = blogCopy(lang)
  const airport = AIRPORT[lang]
  const alternate = airport && (!post || aboutAirport(post))
    ? [airport.path, airport.title]
    : [localePath(lang, 'terms-and-conditions/'), copy.terms]
  return `<nav class="blog-rental-links" aria-label="${copy.rentalLinks}">
    <a href="${localePath(lang, 'cars/')}">${copy.compareFleet}</a>
    <a href="${alternate[0]}">${escape(alternate[1])}</a>
  </nav>`
}

function listing(posts, lang) {
  const copy = blogCopy(lang)
  return `<div class="blog-list wrap">
    <header class="blog-list__intro"><div><h1>${copy.listingTitle}</h1><p class="lead">${copy.listingDescription}</p></div>${rentalLinks(lang)}</header>
    ${posts.length ? `<div class="blog-list__posts">${posts.map((post, index) => {
      const article = post[lang]
      return `<article class="blog-card${index === 0 ? ' blog-card--lead' : ''}">
        <a class="blog-card__link" href="${pagePath(lang, post.slug)}" aria-labelledby="blog-item-${index}">
          <div class="blog-card__image">${photo(post, lang, index === 0)}</div>
          <div class="blog-card__content">
            ${time(post.publishedAt, lang)}
            <h2 id="blog-item-${index}">${escape(article.title)}</h2>
            <p>${escape(article.description)}</p>
            <span class="blog-card__more" aria-hidden="true">${copy.read} <span>→</span></span>
          </div>
        </a>
      </article>`
    }).join('')}</div>` : `<p class="blog-list__empty">${copy.noPosts}</p>`}
  </div>`
}

function articleBody(post, posts, lang) {
  const copy = blogCopy(lang)
  const article = post[lang]
  const sections = article.sections.map((section, index) => ({ ...section, id: `guide-section-${index + 1}` }))
  const headings = sections.filter(section => section.heading)
  const sources = article.sources?.map(source => `<li><a href="${escape(source.url)}">${escape(source.label)}</a></li>`).join('')
  const airportGuide = pagePath(lang, post.slug) === AIRPORT[lang]?.guide
  const quoteUrl = REQUIRED_LANGS.includes(lang) ? `/?lang=${lang}${airportGuide ? '&amp;pickup=airport' : ''}#contact` : localePath(lang, 'contact-location/')
  const related = posts.filter(entry => entry.slug !== post.slug)
    .sort((a, b) => Number(aboutAirport(b) === aboutAirport(post)) - Number(aboutAirport(a) === aboutAirport(post)))
    .slice(0, 3)
  return `<article class="blog-article wrap">
    <a class="blog-back" href="${pagePath(lang)}"><span aria-hidden="true">←</span> ${copy.back}</a>
    <header class="blog-article__hero">
      <div class="blog-article__intro">
        <div class="blog-article__dates">
          ${time(post.publishedAt, lang)}
          ${post.updatedAt && post.updatedAt !== post.publishedAt ? `<span>${copy.updated} ${time(post.updatedAt, lang)}</span>` : ''}
        </div>
        <h1>${escape(article.title)}</h1>
        <p class="lead">${escape(article.description)}</p>
      </div>
      <div class="blog-article__image">${photo(post, lang, true)}</div>
    </header>
    <div class="blog-article__layout${headings.length > 1 ? ' blog-article__layout--indexed' : ''}">
      ${headings.length > 1 ? `<nav class="blog-toc" aria-labelledby="blog-toc-title">
        <p id="blog-toc-title">${copy.contents}</p>
        <ul>${headings.map(section => `<li><a href="#${section.id}">${escape(section.heading)}</a></li>`).join('')}</ul>
      </nav>` : ''}
      <div class="blog-article__content">
      ${sections.map(section => `<div class="blog-article__section"${section.heading ? ` id="${section.id}"` : ''}>${section.heading ? `<h2>${escape(section.heading)}</h2>` : ''}${section.paragraphs.map(paragraph => `<p>${escape(paragraph)}</p>`).join('')}</div>`).join('')}
      ${sources ? `<section class="blog-article__sources"><h2>${copy.sources}</h2><ul>${sources}</ul></section>` : ''}
      <div class="blog-article__actions">
        <a class="btn btn--ink" href="${quoteUrl}">${copy.quote} <span aria-hidden="true">↗</span></a>
        ${rentalLinks(lang, post)}
      </div>
      ${related.length ? `<section class="blog-article__sources"><h2>${copy.related}</h2><ul>${related.map(entry =>
        `<li><a href="${pagePath(lang, entry.slug)}">${escape(entry[lang].title)}</a></li>`).join('')}</ul></section>` : ''}
      </div>
    </div>
  </article>`
}

function body({ lang, post, posts, populatedListings }) {
  const copy = blogCopy(lang)
  const home = localePath(lang)
  const brand = `<a class="blog-brand" href="${home}"><img src="/favicon.svg" width="22" height="22" alt="">Public Rent a Car</a>`
  return `<a class="skip" href="#blog-main">${copy.skip}</a>
  <header class="blog-header">
    <div class="blog-header__inner wrap">
      ${brand}
      <nav class="blog-header__links" aria-label="${copy.nav}">
        <a href="${home}">${copy.home}</a><a href="${localePath(lang, 'cars/')}">${copy.fleet}</a><a href="${pagePath(lang)}" aria-current="${post ? 'location' : 'page'}">${copy.blog}</a>
      </nav>
      <div class="blog-header__langs" role="group" aria-label="${copy.language}">
        ${(post ? postLanguages(post) : populatedListings).map(code => `<a href="${pagePath(code, post?.slug)}" hreflang="${LOCALES[code].tag}" lang="${LOCALES[code].tag}" aria-label="${LOCALES[code].label}"${code === lang ? ' aria-current="page"' : ''}>${code.toUpperCase()}</a>`).join('')}
      </div>
    </div>
  </header>
  <main id="blog-main" tabindex="-1">${post ? articleBody(post, posts, lang) : listing(posts, lang)}</main>
  <footer class="blog-footer">
    <div class="blog-footer__inner wrap">${brand}<a class="blog-phone" href="tel:+38169693051">+381 69 693051</a><a href="${localePath(lang, 'contact-location/')}">${copy.contact} <span aria-hidden="true">↗</span></a></div>
    <div class="site-footer-extra wrap">${renderFooterDetails(lang)}</div>
  </footer>`
}

function render(template, options) {
  if (!template.includes(HEAD) || !template.includes(BODY)) throw new Error('Missing blog HTML template markers.')
  return template.replace('<html lang="en">', `<html lang="${LOCALES[options.lang].tag}">`)
    .replace(HEAD, () => head(options)).replace(BODY, () => body(options))
}

export function blogPagePlugin({ origin = 'https://publicrentacar.rs', indexable = false } = {}) {
  const entry = 'blog/index.html'
  return {
    name: 'prc-blog-pages',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const path = new URL(req.url, 'http://localhost').pathname.replace(/\/index\.html$/, '/')
        const match = /^(?:\/([a-z]{2}))?\/blog(?:\/([a-z0-9]+(?:-[a-z0-9]+)*))?\/?$/.exec(path)
        if (!match || !['GET', 'HEAD'].includes(req.method)) return next()
        const lang = match[1] || 'en'
        if (!LANGS.includes(lang) || match[1] === 'en') return next()
        try {
          const allPosts = readBlogPosts()
          const posts = allPosts.filter(post => Object.hasOwn(post, lang))
          const post = posts.find(item => item.slug === match[2])
          if (match[2] && !post) return next()
          const html = render(readFileSync(resolve(ROOT, entry), 'utf8'), {
            lang, post, posts, populatedListings: listingLanguages(allPosts), origin, indexable: false,
          })
          const transformed = await server.transformIndexHtml(`/${entry}`, html, req.url)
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
        const builtEntry = bundle[entry]
        if (builtEntry?.type !== 'asset') this.error(`Missing Vite blog HTML entry: ${entry}`)
        const template = builtEntry.source.toString()
        const posts = readBlogPosts()
        const populatedListings = listingLanguages(posts)
        for (const lang of LANGS) {
          const localizedPosts = posts.filter(post => Object.hasOwn(post, lang))
          for (const post of [undefined, ...localizedPosts]) {
            const fileName = `${pagePath(lang, post?.slug).slice(1)}index.html`
            const source = render(template, { lang, post, posts: localizedPosts, populatedListings, origin, indexable })
            if (fileName === entry) builtEntry.source = source
            else this.emitFile({ type: 'asset', fileName, source })
          }
        }
      },
    },
  }
}
