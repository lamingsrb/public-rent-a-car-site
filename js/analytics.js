import { advertisingPageLocation, inquiryAdClickHref } from './lib/ad-click.js'

const STORAGE_KEY = 'prc.measurement-consent.v1'
const GA4_ID = typeof __PRC_GA4_ID__ === 'string' ? __PRC_GA4_ID__.trim() : ''
const ADS_SEND_TO = typeof __PRC_ADS_SEND_TO__ === 'string' ? __PRC_ADS_SEND_TO__.trim() : ''
const analyticsId = /^G-[A-Z0-9]+$/.test(GA4_ID) ? GA4_ID : ''
const advertisingId = /^AW-[0-9]+\/[A-Za-z0-9_-]+$/.test(ADS_SEND_TO) ? ADS_SEND_TO.split('/')[0] : ''
const purposes = [analyticsId && 'analytics', advertisingId && 'advertising'].filter(Boolean)
const denied = {
  analytics_storage: 'denied',
  ad_storage: 'denied',
  ad_user_data: 'denied',
  ad_personalization: 'denied',
}

const copy = {
  en: {
    title: 'Privacy choices',
    both: 'With your permission, we use Google to measure site usage and how ads lead to inquiries.',
    analyticsIntro: 'With your permission, we use Google Analytics to measure site usage.',
    advertisingIntro: 'With your permission, we use Google to measure how ads lead to inquiries.',
    allow: 'Allow optional',
    reject: 'Reject optional',
    settings: 'Privacy settings',
    policy: 'Privacy policy',
    analytics: 'Site analytics',
    analyticsDetail: 'Measure page visits and successful inquiries.',
    advertising: 'Advertising measurement',
    advertisingDetail: 'Measure successful inquiries from Google Ads.',
    save: 'Save choices',
    cancel: 'Cancel',
  },
  sr: {
    title: 'Izbor privatnosti',
    both: 'Uz vašu saglasnost koristimo Google za merenje poseta sajtu i upita pristiglih preko oglasa.',
    analyticsIntro: 'Uz vašu saglasnost koristimo Google Analytics za merenje poseta sajtu.',
    advertisingIntro: 'Uz vašu saglasnost koristimo Google za merenje upita pristiglih preko oglasa.',
    allow: 'Dozvoli opcionalno',
    reject: 'Odbij opcionalno',
    settings: 'Podešavanja privatnosti',
    policy: 'Politika privatnosti',
    analytics: 'Analitika sajta',
    analyticsDetail: 'Merenje poseta stranicama i uspešno poslatih upita.',
    advertising: 'Merenje oglasa',
    advertisingDetail: 'Merenje uspešno poslatih upita preko Google oglasa.',
    save: 'Sačuvaj izbor',
    cancel: 'Otkaži',
  },
  de: {
    title: 'Datenschutzauswahl',
    both: 'Mit Ihrer Einwilligung nutzen wir Google, um Besuche auf der Website und Anfragen über Anzeigen zu messen.',
    analyticsIntro: 'Mit Ihrer Einwilligung nutzen wir Google Analytics, um Besuche auf der Website zu messen.',
    advertisingIntro: 'Mit Ihrer Einwilligung nutzen wir Google, um Anfragen über Anzeigen zu messen.',
    allow: 'Optionale erlauben', reject: 'Optionale ablehnen', settings: 'Datenschutzeinstellungen', policy: 'Datenschutzerklärung',
    analytics: 'Website-Analyse', analyticsDetail: 'Seitenbesuche und erfolgreich gesendete Anfragen messen.',
    advertising: 'Werbemessung', advertisingDetail: 'Erfolgreich gesendete Anfragen über Google Ads messen.',
    save: 'Auswahl speichern', cancel: 'Abbrechen',
  },
  it: {
    title: 'Scelte sulla privacy',
    both: 'Con il tuo consenso, usiamo Google per misurare le visite al sito e le richieste ricevute tramite gli annunci.',
    analyticsIntro: 'Con il tuo consenso, usiamo Google Analytics per misurare le visite al sito.',
    advertisingIntro: 'Con il tuo consenso, usiamo Google per misurare le richieste ricevute tramite gli annunci.',
    allow: 'Consenti le opzioni', reject: 'Rifiuta le opzioni', settings: 'Impostazioni sulla privacy', policy: 'Informativa sulla privacy',
    analytics: 'Analisi del sito', analyticsDetail: 'Misura le visite alle pagine e le richieste inviate con successo.',
    advertising: 'Misurazione degli annunci', advertisingDetail: 'Misura le richieste inviate con successo tramite Google Ads.',
    save: 'Salva le scelte', cancel: 'Annulla',
  },
  ru: {
    title: 'Выбор настроек конфиденциальности',
    both: 'С вашего согласия мы используем Google для подсчёта посещений сайта и заявок, поступивших через рекламу.',
    analyticsIntro: 'С вашего согласия мы используем Google Analytics для подсчёта посещений сайта.',
    advertisingIntro: 'С вашего согласия мы используем Google для подсчёта заявок, поступивших через рекламу.',
    allow: 'Разрешить необязательные', reject: 'Отклонить необязательные', settings: 'Настройки конфиденциальности', policy: 'Политика конфиденциальности',
    analytics: 'Аналитика сайта', analyticsDetail: 'Подсчёт просмотров страниц и успешно отправленных заявок.',
    advertising: 'Статистика рекламы', advertisingDetail: 'Подсчёт успешно отправленных заявок через Google Ads.',
    save: 'Сохранить выбор', cancel: 'Отмена',
  },
  tr: {
    title: 'Gizlilik tercihleri',
    both: 'Onayınızla site ziyaretlerini ve reklamlardan gelen talepleri ölçmek için Google’ı kullanırız.',
    analyticsIntro: 'Onayınızla site ziyaretlerini ölçmek için Google Analytics’i kullanırız.',
    advertisingIntro: 'Onayınızla reklamlardan gelen talepleri ölçmek için Google’ı kullanırız.',
    allow: 'İsteğe bağlı olanlara izin ver', reject: 'İsteğe bağlı olanları reddet', settings: 'Gizlilik ayarları', policy: 'Gizlilik politikası',
    analytics: 'Site analizi', analyticsDetail: 'Sayfa ziyaretlerini ve başarıyla gönderilen talepleri ölçer.',
    advertising: 'Reklam ölçümü', advertisingDetail: 'Google Ads üzerinden başarıyla gönderilen talepleri ölçer.',
    save: 'Tercihleri kaydet', cancel: 'İptal',
  },
}

let initialized = false

function readChoices() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY))
    return Object.fromEntries(purposes.map((purpose) => [purpose, typeof saved?.[purpose] === 'boolean' ? saved[purpose] : undefined]))
  } catch {
    return {}
  }
}

function tag() {
  window.dataLayer.push(arguments)
}

function readPage() {
  let referrer = ''
  try {
    const url = new URL(document.referrer)
    if (url.protocol === 'https:' || url.protocol === 'http:') referrer = url.origin
  } catch {}
  return { page_location: `${location.origin}${location.pathname}`, page_referrer: referrer }
}

function startMeasurement() {
  let activeTag = false
  let analyticsConfigured = false
  let advertisingConfigured = false
  const page = readPage()

  return (choices) => {
    const analytics = Boolean(analyticsId && choices.analytics === true)
    const advertising = Boolean(advertisingId && choices.advertising === true)
    if (!activeTag && !analytics && !advertising) return

    if (!activeTag) {
      window.dataLayer ||= []
      tag('consent', 'default', denied)
      tag('set', 'ads_data_redaction', true)
      tag('set', page)
      tag('js', new Date())
    }

    const adState = advertising ? 'granted' : 'denied'
    if (analyticsId) window[`ga-disable-${analyticsId}`] = !analytics
    tag('consent', 'update', {
      analytics_storage: analytics ? 'granted' : 'denied',
      ad_storage: adState,
      // Standard conversion events only. Do not let account settings enable enhanced conversions.
      ad_user_data: 'denied',
      ad_personalization: 'denied',
    })

    if (analytics && !analyticsConfigured) {
      analyticsConfigured = true
      tag('config', analyticsId, {
        send_page_view: false,
        allow_google_signals: false,
        allow_ad_personalization_signals: false,
      })
      tag('event', 'page_view', { send_to: analyticsId, ...page })
    }

    if (advertising && !advertisingConfigured) {
      advertisingConfigured = true
      tag('config', advertisingId, {
        allow_ad_personalization_signals: false,
        page_location: advertisingPageLocation(new URL(location.href)),
      })
    }
    if (!advertising) advertisingConfigured = false

    if (!activeTag) {
      activeTag = true
      const script = document.createElement('script')
      script.async = true
      script.referrerPolicy = 'no-referrer'
      script.src = `https://www.googletagmanager.com/gtag/js?id=${analytics ? analyticsId : advertisingId}`
      document.head.append(script)
    }
  }
}

const panel = `
  <section class="prc-consent__banner" aria-labelledby="prc-consent-title" hidden>
    <h2 id="prc-consent-title" data-copy="title"></h2>
    <p data-intro></p>
    <a class="prc-consent__policy" data-policy data-copy="policy" href="/privacy-policy/"></a>
    <div class="prc-consent__actions">
      <button type="button" data-action="reject" data-copy="reject"></button>
      <button type="button" data-action="allow" data-copy="allow"></button>
      <button type="button" data-action="settings" data-copy="settings"></button>
    </div>
  </section>
  <dialog class="prc-consent__dialog" aria-labelledby="prc-consent-settings-title">
    <h2 id="prc-consent-settings-title" data-copy="settings"></h2>
    <label class="prc-consent__option" data-purpose="analytics">
      <input type="checkbox" name="analytics">
      <span><strong data-copy="analytics"></strong><small data-copy="analyticsDetail"></small></span>
    </label>
    <label class="prc-consent__option" data-purpose="advertising">
      <input type="checkbox" name="advertising">
      <span><strong data-copy="advertising"></strong><small data-copy="advertisingDetail"></small></span>
    </label>
    <div class="prc-consent__actions">
      <button type="button" data-action="cancel" data-copy="cancel"></button>
      <button type="button" data-action="save" data-copy="save"></button>
    </div>
  </dialog>`

export function initAnalytics() {
  if (initialized || purposes.length === 0) return
  initialized = true

  let choices = readChoices()
  const applyMeasurement = startMeasurement()
  const root = document.createElement('div')
  root.className = 'prc-consent'
  root.innerHTML = panel
  const banner = root.querySelector('.prc-consent__banner')
  const dialog = root.querySelector('dialog')
  for (const row of dialog.querySelectorAll('[data-purpose]')) {
    row.hidden = !purposes.includes(row.dataset.purpose)
  }

  const settingsButton = document.createElement('button')
  settingsButton.type = 'button'
  settingsButton.className = 'prc-consent-settings'
  const footer = document.querySelector('.footer__settings') || document.querySelector('footer')
  if (footer) footer.append(settingsButton)
  else root.append(settingsButton)

  const settingsInputs = Object.fromEntries(purposes.map((purpose) => [purpose, dialog.querySelector(`[name="${purpose}"]`)]))
  function openSettings() {
    for (const purpose of purposes) settingsInputs[purpose].checked = choices[purpose] === true
    dialog.showModal()
  }

  function localize() {
    const tag = document.documentElement.lang.toLowerCase().split('-')[0]
    const lang = Object.hasOwn(copy, tag) ? tag : 'en'
    const strings = copy[lang]
    for (const element of root.querySelectorAll('[data-copy]')) element.textContent = strings[element.dataset.copy]
    root.querySelector('[data-intro]').textContent = purposes.length === 2 ? strings.both : strings[`${purposes[0]}Intro`]
    root.querySelector('[data-policy]').href = `/${lang === 'en' ? '' : `${lang}/`}privacy-policy/`
    settingsButton.textContent = strings.settings
  }

  function saveChoices(getChoice) {
    choices = Object.fromEntries(purposes.map((purpose) => [purpose, getChoice(purpose)]))
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(choices))
    } catch {}
    if (dialog.open) dialog.close()
    banner.hidden = true
    applyMeasurement(choices)
  }

  root.addEventListener('click', (event) => {
    switch (event.target.closest('button')?.dataset.action) {
      case 'settings': return openSettings()
      case 'cancel': return dialog.close()
      case 'allow': return saveChoices(() => true)
      case 'reject': return saveChoices(() => false)
      case 'save': return saveChoices((purpose) => settingsInputs[purpose].checked)
    }
  })
  settingsButton.addEventListener('click', openSettings)
  document.addEventListener('prc:langchange', localize)
  if (advertisingId) {
    const carryClick = (event) => {
      if (choices.advertising === false || event.defaultPrevented) return
      const anchor = event.target?.closest?.('a[href]')
      if (!anchor || anchor.hasAttribute('download')) return
      const original = anchor.getAttribute('href')
      const href = inquiryAdClickHref(original, new URL(location.href))
      if (!href || href === original) return
      anchor.setAttribute('href', href)
      // Let the browser perform the normal click, including keyboard/modifier
      // navigation. Don't leave an identifier on the link if the page stays open.
      setTimeout(() => {
        if (anchor.getAttribute('href') === href) anchor.setAttribute('href', original)
      }, 0)
    }
    document.addEventListener('click', carryClick, { capture: true })
    document.addEventListener('auxclick', (event) => {
      if (event.button === 1) carryClick(event)
    }, { capture: true })
  }
  document.addEventListener('prc:lead', ({ detail }) => {
    const kind = detail?.kind
    if (kind !== 'rental' && kind !== 'contact') return
    if (choices.analytics === true) tag('event', 'generate_lead', { send_to: analyticsId, inquiry_kind: kind })
    if (kind === 'rental' && choices.advertising === true) tag('event', 'conversion', {
      send_to: ADS_SEND_TO,
      page_location: advertisingPageLocation(new URL(location.href)),
    })
  })

  localize()
  banner.hidden = purposes.every((purpose) => typeof choices[purpose] === 'boolean')
  document.body.append(root)
  applyMeasurement(choices)
}
