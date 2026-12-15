import nodemailer from 'nodemailer'
import { createHash } from 'node:crypto'
import { isIP } from 'node:net'
import fleet from '../data/fleet.json' with { type: 'json' }

const maxBodyBytes = 8_192
const retryWindow = 10 * 60 * 1_000
const clientBudget = 8
const maxTracked = 1_000
const locations = new Map([
  ['airport', 'Belgrade Nikola Tesla Airport'],
  ['milos', 'Kneza Miloša 14'],
  ['dobracina', 'Dobračina 59'],
  ['other', 'Other location (confirm with customer)'],
])
const vehicles = new Map(fleet.vehicles.map((vehicle) => [vehicle.id, vehicle]))
const email = /^[^\s@<>,;:"()\[\]\\]+@[^\s@<>,;:"()\[\]\\.]+(?:\.[^\s@<>,;:"()\[\]\\.]+)+$/u
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/

function response(status, body, headers = {}) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } })
}

function smtpConfig(env) {
  const host = env.PRC_SMTP_HOST?.trim()
  const port = Number(env.PRC_SMTP_PORT || 465)
  const user = env.PRC_SMTP_USER?.trim()
  const pass = env.PRC_SMTP_PASSWORD
  const to = env.PRC_INQUIRY_TO?.trim() || 'booking@publicrentacar.rs'
  if (!host || ![465, 587].includes(port) || !user || !email.test(user) || !pass || !email.test(to)) return null
  return { host, port, user, pass, to }
}

function text(value, limit, { multiline = false } = {}) {
  if (value == null) return ''
  if (typeof value !== 'string' || value.length > limit) return null
  const controls = multiline ? /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u : /[\u0000-\u001f\u007f]/u
  return controls.test(value) ? null : value.trim()
}

function civilDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

function belgradeToday(clock) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Belgrade', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(clock())
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return `${values.year}-${values.month}-${values.day}`
}

function parseTrip(input, clock) {
  const { pickup, dropoff, from, to, pickupTime, dropoffTime } = input
  const pickupLabel = locations.get(pickup)
  const dropoffLabel = dropoff === 'same' ? pickupLabel : locations.get(dropoff)
  const car = input.car ? vehicles.get(input.car) : null
  if (!pickupLabel || !dropoffLabel || (input.car && !car)
    || !civilDate(from) || !civilDate(to) || from < belgradeToday(clock)
    || typeof pickupTime !== 'string' || typeof dropoffTime !== 'string'
    || !time.test(pickupTime) || !time.test(dropoffTime)
    || `${to}T${dropoffTime}` <= `${from}T${pickupTime}`) return null

  const carLabel = car ? [car.name, car.model, car.year].filter(Boolean).join(' · ') : 'No car selected'
  return [
    `Vehicle: ${carLabel}`,
    `Pick-up: ${pickupLabel}, ${from} ${pickupTime}`,
    `Return: ${dropoffLabel}, ${to} ${dropoffTime}`,
    'Times are local to Belgrade.',
  ]
}

function parseInquiry(input, clock) {
  if (!input || typeof input !== 'object' || Array.isArray(input)
    || !['rental', 'contact'].includes(input.kind)
    || typeof input.submissionId !== 'string' || !uuid.test(input.submissionId)
    || input.website) return null

  const firstName = text(input.firstName, 80)
  const lastName = text(input.lastName, 80)
  const replyTo = text(input.email, 254)
  const phone = text(input.phone, 40)
  const message = text(input.message, 1_200, { multiline: true })
  const rental = input.kind === 'rental'
  if (!firstName || !lastName || !replyTo || !email.test(replyTo) || !phone
    || phone.replace(/\D/g, '').length < 6 || message === null) return null

  const trip = rental ? parseTrip(input, clock) : []
  if (!trip) return null
  const lines = [`Name: ${firstName} ${lastName}`, `E-mail: ${replyTo}`, `Phone: ${phone}`]
  if (trip.length) lines.push('', ...trip)
  if (message) lines.push('', 'Customer message:', message)

  return {
    id: input.submissionId,
    replyTo,
    subject: rental ? 'Website rental enquiry' : 'Website contact message',
    text: lines.join('\n'),
  }
}

async function parseJson(request) {
  if (!request.body || Number(request.headers.get('content-length')) > maxBodyBytes) return null
  const reader = request.body.getReader()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let bytes = 0
  let source = ''
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      bytes += value.byteLength
      if (bytes > maxBodyBytes) {
        await reader.cancel()
        return null
      }
      source += decoder.decode(value, { stream: true })
    }
    return JSON.parse(source + decoder.decode())
  } catch {
    return null
  } finally {
    reader.releaseLock()
  }
}

function createSmtpTransport(config) {
  return nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.port === 465,
    requireTLS: config.port === 587,
    auth: { user: config.user, pass: config.pass },
    connectionTimeout: 6_000,
    greetingTimeout: 6_000,
    socketTimeout: 8_000,
    disableFileAccess: true,
    disableUrlAccess: true,
  })
}

export async function verifyInquirySmtp(env = process.env) {
  const config = smtpConfig(env)
  if (!config) throw Object.assign(new Error('Valid SMTP settings are required.'), { code: 'ECONFIG' })
  const transport = createSmtpTransport(config)
  try {
    await transport.verify()
  } finally {
    transport.close()
  }
}

async function sendMail(config, inquiry) {
  const transport = createSmtpTransport(config)
  const result = await transport.sendMail({
    from: { name: 'Public Rent a Car website', address: config.user },
    to: config.to,
    replyTo: inquiry.replyTo,
    subject: inquiry.subject,
    text: inquiry.text,
    messageId: `<${inquiry.id}@publicrentacar.rs>`,
  })
  if (!result.accepted.length) throw new Error('SMTP did not accept the message')
}

// Only the rental server holds the write capability. The database assigns time.
// Sending the form must still work when the separate reporting store is offline.
async function writeReceipt(env, request, kind, id) {
  const key = env.PRC_RECEIPTS_WRITER
  const apiKey = env.PRC_RECEIPTS_PUBLISHABLE_KEY
  if (!key && !apiKey) return false
  if (!/^[0-9a-f]{64}$/.test(key || '') || !apiKey?.startsWith('sb_publishable_')) return false
  try {
    const result = await request('https://jlojevrrcvloxroquvem.supabase.co/rest/v1/rpc/prc_record', {
      method: 'POST', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(1800),
      headers: { apikey: apiKey, 'x-prc-writer': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_kind: kind, p_id: id }),
    })
    if (result.ok && (await result.json()) === true) return true
  } catch {}
  console.warn('PRC receipt store unavailable')
  return false
}

export function createInquiryHandler({ env = process.env, send = sendMail, clock = () => new Date(), requestStore = fetch } = {}) {
  const deliveries = new Map()
  const formClients = new Map()
  const phoneClients = new Map()

  function reserveClientAttempt(request, now, clients = formClients) {
    // The deployment platform supplies this header. Skip per-client accounting
    // on other hosts where the same header cannot be trusted.
    if (env.VERCEL !== '1') return 0
    const ip = request.headers.get('x-vercel-forwarded-for')?.trim()
    if (!ip || !isIP(ip)) return 0

    for (const [key, budget] of clients) {
      if (budget.expires <= now) clients.delete(key)
    }
    const key = createHash('sha256').update(ip).digest('base64url')
    const budget = clients.get(key)
    if (budget?.count >= clientBudget) return Math.ceil((budget.expires - now) / 1_000)
    if (!budget && clients.size >= maxTracked) return retryWindow / 1_000
    if (budget) budget.count += 1
    else clients.set(key, { count: 1, expires: now + retryWindow })
    return 0
  }

  return async function handle(request) {
    const config = env.PRC_INQUIRY_ENABLED === 'true' ? smtpConfig(env) : null
    const check = request.method === 'GET' && new URL(request.url).searchParams.get('receipts')
    if (check === 'health' || check === 'options') {
      const ready = Boolean(config) && await writeReceipt(env, requestStore, 'health', null)
      // Browsers receive only a short-lived yes/no capability. The uncached
      // collector probe must still fail when coverage cannot be confirmed.
      if (check === 'options') return response(200, { ready }, { 'Cache-Control': 'private, max-age=60' })
      return response(ready ? 200 : 503, { ready })
    }
    if (request.method === 'GET') return response(200, { available: Boolean(config) })
    if (request.method !== 'POST') return response(405, { sent: false }, { Allow: 'GET, POST' })
    if (request.headers.get('origin') !== new URL(request.url).origin) return response(403, { sent: false })
    if (!config) return response(503, { sent: false })
    if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
      return response(415, { sent: false })
    }

    const input = await parseJson(request)
    if (input?.kind === 'website_phone_click') {
      if (Object.keys(input).length !== 2 || typeof input.id !== 'string' || !uuid.test(input.id)) {
        return response(400, { recorded: false })
      }
      if (reserveClientAttempt(request, Date.now(), phoneClients)) return response(429, { recorded: false })
      const recorded = await writeReceipt(env, requestStore, 'website_phone_click', input.id)
      return response(recorded ? 200 : 503, { recorded })
    }

    const inquiry = parseInquiry(input, clock)
    if (!inquiry) return response(400, { sent: false })

    const now = Date.now()
    for (const [id, delivery] of deliveries) {
      if (delivery.expires <= now) deliveries.delete(id)
    }
    let delivery = deliveries.get(inquiry.id)
    if (!delivery) {
      if (deliveries.size >= maxTracked) return response(503, { sent: false })
      const waitSeconds = reserveClientAttempt(request, now)
      if (waitSeconds) return response(429, { sent: false }, { 'Retry-After': String(waitSeconds) })
      const promise = Promise.resolve().then(async () => {
        await send(config, inquiry)
        if (inquiry.replyTo.toLowerCase() !== 'report-test@publicrentacar.invalid') {
          await writeReceipt(env, requestStore, input.kind, inquiry.id)
        }
      })
      delivery = { expires: now + retryWindow, promise }
      deliveries.set(inquiry.id, delivery)
    }

    try {
      await delivery.promise
      return response(200, { sent: true })
    } catch {
      deliveries.delete(inquiry.id)
      return response(502, { sent: false })
    }
  }
}

export default { fetch: createInquiryHandler() }
