import { advertisingPageLocation, inquiryAdClickHref } from './lib/ad-click.js'
import { resolveAdsTargets } from './lib/ads-targets.js'

const STORAGE_KEY = 'prc.measurement-consent.v2'
const LEGACY_STORAGE_KEY = 'prc.measurement-consent.v1'
const GA4_ID = typeof __PRC_GA4_ID__ === 'string' ? __PRC_GA4_ID__.trim() : ''
const analyticsId = /^G-[A-Z0-9]+$/.test(GA4_ID) ? GA4_ID : ''
const ads = resolveAdsTargets({
  rental: typeof __PRC_ADS_SEND_TO__ === 'string' ? __PRC_ADS_SEND_TO__ : '',
  contact: typeof __PRC_ADS_CONTACT_SEND_TO__ === 'string' ? __PRC_ADS_CONTACT_SEND_TO__ : '',
  phone: typeof __PRC_ADS_PHONE_SEND_TO__ === 'string' ? __PRC_ADS_PHONE_SEND_TO__ : '',
})
const advertisingId = ads.id
const googlePurposes = [analyticsId && 'analytics', advertisingId && 'advertising'].filter(Boolean)
const allPurposes = [...googlePurposes, 'phoneStats']
const denied = {
  analytics_storage: 'denied',
  ad_storage: 'denied',
  ad_user_data: 'denied',
  ad_personalization: 'denied',
}

const copy = {
  en: {
    title: 'Privacy choices',
    phoneStats: 'Call button statistics', phoneStatsIntro: 'We can also count taps on the call button separately.',
    phoneStatsDetail: 'With your permission, we record a random event code, the time and the click itself. We do not record the phone number or the conversation. A tap alone does not confirm a call.',
    both: 'With your permission, Google measures visits and receives ad click and conversion signals. We do not send form details to Google.',
    analyticsIntro: 'With your permission, we use Google Analytics to measure site usage.',
    advertisingIntro: 'With your permission, we send ad click and conversion signals to Google for inquiries and clicks to call. We do not send form details to Google.',
    allow: 'Allow optional',
    reject: 'Reject optional',
    settings: 'Privacy settings',
    policy: 'Privacy policy',
    analytics: 'Site analytics',
    analyticsDetail: 'Measure page visits, sent inquiries and clicks to call.',
    advertising: 'Advertising measurement',
    advertisingDetail: 'Send ad click and conversion signals to Google for sent inquiries and clicks to call.',
    save: 'Save choices',
    cancel: 'Cancel',
  },
  sr: {
    title: 'Izbor privatnosti',
    phoneStats: 'Klikovi na dugme za poziv', phoneStatsIntro: 'Zasebno možemo da brojimo klikove na dugme za poziv.',
    phoneStatsDetail: 'Uz Vašu saglasnost beležimo samo klik, vreme i nasumičnu oznaku događaja. Ne čuvamo broj telefona i ne snimamo razgovor. Klik ne potvrđuje da je poziv uspostavljen.',
    both: 'Uz vašu saglasnost Google meri posete i prima signale o klikovima na oglase i konverzijama. Sadržaj obrazaca ne šaljemo Google-u.',
    analyticsIntro: 'Uz vašu saglasnost koristimo Google Analytics za merenje poseta sajtu.',
    advertisingIntro: 'Uz vašu saglasnost Google-u šaljemo signale o klikovima na oglase i konverzijama za upite i klikove za poziv. Sadržaj obrazaca ne šaljemo Google-u.',
    allow: 'Dozvoli opcionalno',
    reject: 'Odbij opcionalno',
    settings: 'Podešavanja privatnosti',
    policy: 'Politika privatnosti',
    analytics: 'Analitika sajta',
    analyticsDetail: 'Merenje poseta, poslatih upita i klikova na broj telefona.',
    advertising: 'Merenje oglasa',
    advertisingDetail: 'Slanje signala o klikovima na oglase i konverzijama Google-u za poslate upite i klikove za poziv.',
    save: 'Sačuvaj izbor',
    cancel: 'Otkaži',
  },
  de: {
    title: 'Datenschutzauswahl',
    phoneStats: 'Klicks auf die Anruftaste', phoneStatsIntro: 'Wir können Klicks auf die Anruftaste auch separat zählen.',
    phoneStatsDetail: 'Mit Ihrer Einwilligung erfassen wir nur den Klick, die Uhrzeit und eine zufällige Ereigniskennung. Wir speichern keine Telefonnummern und zeichnen keine Gespräche auf. Ein Klick bestätigt keine Verbindung.',
    both: 'Mit Ihrer Einwilligung misst Google Besuche und empfängt Signale zu Anzeigenklicks und Conversions. Wir senden keine Formularinhalte an Google.',
    analyticsIntro: 'Mit Ihrer Einwilligung nutzen wir Google Analytics, um Besuche auf der Website zu messen.',
    advertisingIntro: 'Mit Ihrer Einwilligung senden wir Google Signale zu Anzeigenklicks und Conversions für Anfragen und Klicks auf Anruflinks. Formularinhalte werden nicht übermittelt.',
    allow: 'Optionale erlauben', reject: 'Optionale ablehnen', settings: 'Datenschutzeinstellungen', policy: 'Datenschutzerklärung',
    analytics: 'Website-Analyse', analyticsDetail: 'Seitenbesuche, gesendete Anfragen und Klicks auf Telefonnummern messen.',
    advertising: 'Werbemessung', advertisingDetail: 'Signale zu Anzeigenklicks und Conversions für gesendete Anfragen und Klicks auf Anruflinks an Google senden.',
    save: 'Auswahl speichern', cancel: 'Abbrechen',
  },
  it: {
    title: 'Scelte sulla privacy',
    phoneStats: 'Clic sul pulsante di chiamata', phoneStatsIntro: 'Possiamo anche contare separatamente i clic sul pulsante di chiamata.',
    phoneStatsDetail: 'Con il tuo consenso registriamo solo il clic, l’orario e un codice casuale per l’evento. Non conserviamo il numero di telefono né registriamo la conversazione. Un clic non conferma che la chiamata sia andata a buon fine.',
    both: 'Con il tuo consenso, Google misura le visite e riceve segnali su clic sugli annunci e conversioni. I contenuti dei moduli non vengono inviati a Google.',
    analyticsIntro: 'Con il tuo consenso, usiamo Google Analytics per misurare le visite al sito.',
    advertisingIntro: 'Con il tuo consenso, inviamo a Google segnali su clic sugli annunci e conversioni per richieste e clic per chiamare. Non inviamo i contenuti dei moduli.',
    allow: 'Consenti le opzioni', reject: 'Rifiuta le opzioni', settings: 'Impostazioni sulla privacy', policy: 'Informativa sulla privacy',
    analytics: 'Analisi del sito', analyticsDetail: 'Misura le visite, le richieste inviate e i clic sul numero di telefono.',
    advertising: 'Misurazione degli annunci', advertisingDetail: 'Invia a Google segnali su clic sugli annunci e conversioni per richieste inviate e clic per chiamare.',
    save: 'Salva le scelte', cancel: 'Annulla',
  },
  ru: {
    title: 'Выбор настроек конфиденциальности',
    phoneStats: 'Нажатия на кнопку звонка', phoneStatsIntro: 'Мы также можем отдельно учитывать нажатия на кнопку звонка.',
    phoneStatsDetail: 'С вашего согласия мы сохраняем только факт нажатия, время и случайный код события. Номер телефона не сохраняется, разговор не записывается. Нажатие не подтверждает соединение.',
    both: 'С вашего согласия Google учитывает посещения и получает сигналы о переходах по рекламе и конверсиях. Содержимое форм Google не передаётся.',
    analyticsIntro: 'С вашего согласия мы используем Google Analytics для подсчёта посещений сайта.',
    advertisingIntro: 'С вашего согласия мы передаём Google сигналы о переходах по рекламе и конверсиях для заявок и нажатий на ссылки для звонка. Содержимое форм не передаётся.',
    allow: 'Разрешить необязательные', reject: 'Отклонить необязательные', settings: 'Настройки конфиденциальности', policy: 'Политика конфиденциальности',
    analytics: 'Аналитика сайта', analyticsDetail: 'Подсчёт просмотров, отправленных заявок и нажатий на номер телефона.',
    advertising: 'Статистика рекламы', advertisingDetail: 'Передача Google сигналов о переходах по рекламе и конверсиях для отправленных заявок и нажатий на ссылки для звонка.',
    save: 'Сохранить выбор', cancel: 'Отмена',
  },
  tr: {
    title: 'Gizlilik tercihleri',
    phoneStats: 'Arama düğmesi tıklamaları', phoneStatsIntro: 'Arama düğmesine yapılan tıklamaları ayrıca sayabiliriz.',
    phoneStatsDetail: 'İzninizle yalnızca tıklamayı, saati ve rastgele bir etkinlik kodunu kaydederiz. Telefon numarasını saklamayız ve konuşmayı kaydetmeyiz. Tıklama, görüşmenin gerçekleştiğini göstermez.',
    both: 'Onayınızla Google ziyaretleri ölçer ve reklam tıklaması ile dönüşüm sinyalleri alır. Form içeriklerini Google’a göndermeyiz.',
    analyticsIntro: 'Onayınızla site ziyaretlerini ölçmek için Google Analytics’i kullanırız.',
    advertisingIntro: 'Onayınızla Google’a talepler ve arama bağlantısı tıklamaları için reklam tıklaması ve dönüşüm sinyalleri göndeririz. Form içeriklerini göndermeyiz.',
    allow: 'İsteğe bağlı olanlara izin ver', reject: 'İsteğe bağlı olanları reddet', settings: 'Gizlilik ayarları', policy: 'Gizlilik politikası',
    analytics: 'Site analizi', analyticsDetail: 'Sayfa ziyaretlerini, gönderilen talepleri ve arama bağlantısı tıklamalarını ölçer.',
    advertising: 'Reklam ölçümü', advertisingDetail: 'Gönderilen talepler ve arama bağlantısı tıklamaları için Google’a reklam tıklaması ve dönüşüm sinyalleri gönderir.',
    save: 'Tercihleri kaydet', cancel: 'İptal',
  },
}

let initialized = false

function savedChoices(key) {
  try {
    return JSON.parse(localStorage.getItem(key))
  } catch {
    return null
  }
}

function readChoices() {
  const saved = savedChoices(STORAGE_KEY)
  const prior = savedChoices(LEGACY_STORAGE_KEY)
  return Object.fromEntries(allPurposes.map((purpose) => {
    const value = saved?.[purpose]
    if (typeof value === 'boolean') return [purpose, value]
    // A prior Google preference never grants permission for our own counter.
    if (purpose === 'phoneStats' && (saved || prior)) return [purpose, false]
    const previous = prior?.[purpose]
    // Earlier permission did not include Google Ads measurement data. Keep
    // any refusal, and ask users to make a new advertising choice before granting it.
    if (purpose === 'advertising') return [purpose, previous === false ? false : undefined]
    return [purpose, typeof previous === 'boolean' ? previous : undefined]
  }))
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
      ad_user_data: adState,
      ad_personalization: 'denied',
    })

    if (analytics && !analyticsConfigured) {
      analyticsConfigured = true
      // Derive a channel only with advertising consent. Keep query strings and
      // user-entered parameters out of GA4, even when the Ads destination needs IDs.
      const paid = advertising && new URL(advertisingPageLocation(new URL(location.href))).search
      tag('config', analyticsId, {
        ...(paid ? { campaign_source: 'google', campaign_medium: 'cpc' } : {}),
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
    <label class="prc-consent__option" data-purpose="phoneStats">
      <input type="checkbox" name="phoneStats">
      <span><strong data-copy="phoneStats"></strong><small data-copy="phoneStatsDetail"></small></span>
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

// A first-party capability check, with no cookies, identifiers or event data.
// Only offer the optional counter if the rental store confirms readiness.
async function phoneStatsReady() {
  try {
    const response = await fetch('/api/inquiry?receipts=options', {
      credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error', signal: AbortSignal.timeout(3000),
    })
    return response.ok && (await response.json()).ready === true
  } catch {
    return false
  }
}

export function initAnalytics() {
  if (initialized || (!googlePurposes.length && !['publicrentacar.rs', 'www.publicrentacar.rs'].includes(location.hostname))) return
  initialized = true

  let choices = readChoices()
  const applyMeasurement = startMeasurement()
  const readiness = phoneStatsReady()
  let purposes = googlePurposes
  const root = document.createElement('div')
  root.className = 'prc-consent'
  root.innerHTML = panel
  const banner = root.querySelector('.prc-consent__banner')
  const dialog = root.querySelector('dialog')

  const settingsButton = document.createElement('button')
  settingsButton.type = 'button'
  settingsButton.className = 'prc-consent-settings'
  const footer = document.querySelector('.footer__settings') || document.querySelector('footer')

  const settingsInputs = Object.fromEntries(allPurposes.map((purpose) => [purpose, dialog.querySelector(`[name="${purpose}"]`)]))
  function openSettings() {
    for (const purpose of purposes) settingsInputs[purpose].checked = choices[purpose] === true
    dialog.showModal()
  }

  function localize() {
    const tag = document.documentElement.lang.toLowerCase().split('-')[0]
    const lang = Object.hasOwn(copy, tag) ? tag : 'en'
    const strings = copy[lang]
    for (const element of root.querySelectorAll('[data-copy]')) element.textContent = strings[element.dataset.copy]
    const googleIntro = googlePurposes.length === 2 ? strings.both : strings[`${googlePurposes[0]}Intro`]
    root.querySelector('[data-intro]').textContent = [googleIntro, purposes.includes('phoneStats') && strings.phoneStatsIntro].filter(Boolean).join(' ')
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
  const recordAds = (target, receiptId) => {
    if (!target || choices.advertising !== true) return
    tag('event', 'conversion', {
      send_to: target,
      ...(receiptId ? { transaction_id: receiptId } : {}),
      page_location: advertisingPageLocation(new URL(location.href)),
      // Explicitly opt this event out of enhanced/user-provided data. Never
      // populate this object from the inquiry or the telephone link.
      user_data: {},
    })
  }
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
  const submitted = new Set()
  document.addEventListener('prc:lead', ({ detail }) => {
    const kind = detail?.kind
    if (kind !== 'rental' && kind !== 'contact') return
    const id = detail?.receiptId
    if (typeof id !== 'string' || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(id) || submitted.has(id)) return
    submitted.add(id)
    if (analyticsId && choices.analytics === true) tag('event', 'generate_lead', { send_to: analyticsId, inquiry_kind: kind })
    recordAds(ads[kind], id)
  })
  let lastPhone = -Infinity
  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || !event.isTrusted || event.detail > 1) return
    const phoneAction = event.target?.closest?.(
      'a[href^="tel:" i]:not([download]), form[data-inquiry-form="rental"] button[data-send="tel"]:not(:disabled)'
    )
    if (!phoneAction || performance.now() - lastPhone < 800) return
    lastPhone = performance.now()
    if (analyticsId && choices.analytics === true) {
      tag('event', 'phone_click', { send_to: analyticsId, placement: phoneAction.tagName === 'A' ? 'link' : 'form' })
    }
    recordAds(ads.phone)
    // The dialer is never blocked. Re-check consent after a slow readiness
    // response. The fresh event nonce carries no customer or ad identifiers.
    const selected = choices
    if (selected.phoneStats === true) void readiness.then(ready => {
      if (!ready || selected !== choices || choices.phoneStats !== true) return
      return fetch('/api/inquiry', {
        method: 'POST', credentials: 'omit', referrer: '', keepalive: true, redirect: 'error',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'website_phone_click', id: crypto.randomUUID() }),
      })
    }).catch(() => {})
  })

  // A slow or unavailable optional store cannot delay previously consented
  // Google measurement or the inquiry handlers. Never expose an inactive option.
  applyMeasurement(choices)
  void readiness.then(ready => {
    if (ready) purposes = allPurposes
    if (!purposes.length) return
    for (const row of dialog.querySelectorAll('[data-purpose]')) {
      if (!purposes.includes(row.dataset.purpose)) row.remove()
    }
    localize()
    banner.hidden = purposes.every(purpose => typeof choices[purpose] === 'boolean')
    document.body.append(root)
    if (footer) footer.append(settingsButton)
    else root.append(settingsButton)
  })
}
