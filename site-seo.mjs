import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'

const businessOrigin = 'https://publicrentacar.rs'
const demoOrigin = 'https://public-rent-a-car.vercel.app'
const robotsMeta = /\s*<meta name="robots" content="noindex, nofollow">/
const escape = value => String(value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch])

export function siteLaunch(env = process.env) {
  const base = new URL(env.SITE_URL || demoOrigin)
  if (base.protocol !== 'https:' || base.username || base.password || base.pathname !== '/' || base.search || base.hash) {
    throw new Error('SITE_URL must be an HTTPS origin without a path or credentials.')
  }
  const origin = base.origin
  const indexable = env.SITE_INDEXABLE === 'true' && origin === businessOrigin && env.VERCEL_ENV !== 'preview'
  return { origin, indexable }
}

function translatedHome(html, root, origin) {
  const directory = resolve(root, 'i18n/sr')
  const dictionary = Object.assign({}, ...readdirSync(directory)
    .filter(file => file.endsWith('.json')).map(file => JSON.parse(readFileSync(resolve(directory, file), 'utf8'))))

  return html
    .replace('<html lang="en">', '<html lang="sr-Latn">')
    .replace(`rel="canonical" href="${origin}/"`, `rel="canonical" href="${origin}/sr/"`)
    .replace(`property="og:url" content="${origin}/"`, `property="og:url" content="${origin}/sr/"`)
    .replace('property="og:locale" content="en_US"', 'property="og:locale" content="sr_RS"')
    .replace('property="og:locale:alternate" content="sr_RS"', 'property="og:locale:alternate" content="en_US"')
    .replace(/<([a-z][\w-]*)\b([^>]*\sdata-i18n="([^"]+)"[^>]*)>([^<>]*)<\/\1>/gi,
      (markup, tag, attrs, key) => typeof dictionary[key] === 'string' && !attrs.includes('data-i18n-html')
        ? `<${tag}${attrs}>${escape(dictionary[key])}</${tag}>` : markup)
    .replace(/<(h[12])\b([^>]*\sdata-i18n="(cover\.(?:title|detailTitle|pickupTitle|roadTitle)|fleet\.title)"[^>]*\sdata-i18n-html\b[^>]*)>[\s\S]*?<\/\1>/g,
      (markup, tag, attrs, key) => {
        if (typeof dictionary[key] !== 'string') return markup
        const title = escape(dictionary[key]).replace(/&lt;(br|\/?em)&gt;/g, '<$1>')
        return `<${tag}${attrs}>${title}</${tag}>`
      })
    .replace(/<([a-z][\w-]*)\b([^>]*\sdata-i18n-attr="([^"]+)"[^>]*)>/gi, (_, tag, attributes, rules) => {
      for (const rule of rules.split(';')) {
        const [attr, key] = rule.split(':').map(part => part.trim())
        if (!/^[\w-]+$/.test(attr) || typeof dictionary[key] !== 'string') continue
        const pattern = new RegExp(`(\\s${attr}=")[^"]*(")`)
        attributes = attributes.replace(pattern, (_value, prefix, suffix) => prefix + escape(dictionary[key]) + suffix)
      }
      return `<${tag}${attributes}>`
    })
}

export function siteSeoPlugin({ origin, indexable, paths, blogDates }) {
  let root
  return {
    name: 'prc-site-seo',
    apply: 'build',
    enforce: 'post',
    configResolved(config) { root = config.root },
    generateBundle: {
      order: 'post',
      handler(_options, bundle) {
        const home = bundle['index.html']
        if (!home || home.type !== 'asset' || typeof home.source !== 'string') throw new Error('Home page missing from the build.')
        const languageLinks = [
          ['en', '/'], ['sr-Latn', '/sr/'], ['de', '/de/'], ['it', '/it/'], ['ru', '/ru/'], ['tr', '/tr/'], ['x-default', '/'],
        ].map(([lang, path]) => `  <link rel="alternate" hreflang="${lang}" href="${origin}${path}">`).join('\n')
        if (indexable) home.source = home.source.replace(robotsMeta, '')
        home.source = home.source.replace('</head>', `${languageLinks}\n</head>`)
        this.emitFile({ type: 'asset', fileName: 'sr/index.html', source: translatedHome(home.source, root, origin) })

        const robots = indexable ? `User-agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n` : 'User-agent: *\nDisallow: /\n'
        this.emitFile({ type: 'asset', fileName: 'robots.txt', source: robots })
        if (!indexable) return
        const dates = blogDates()
        const indexedPaths = [...new Set(['/', '/sr/', ...paths(), ...dates.keys()])].sort()
        const entries = indexedPaths.map(path => {
          if (!/^\/(?:[a-z0-9]+(?:-[a-z0-9]+)*\/)*$/.test(path)) throw new Error(`Invalid sitemap path: ${path}`)
          const modified = dates.get(path)
          const lastmod = modified ? `<lastmod>${escape(modified)}</lastmod>` : ''
          return `  <url><loc>${escape(origin + path)}</loc>${lastmod}</url>`
        })
        this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: '<?xml version="1.0" encoding="UTF-8"?>\n' +
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + entries.join('\n') + '\n</urlset>\n' })
      },
    },
  }
}
