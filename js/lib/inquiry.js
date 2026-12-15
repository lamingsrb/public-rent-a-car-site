import { tr } from './tr.js'

const endpoint = '/api/inquiry'
const messages = {
  pending: 'Sending…',
  success: 'Your message was sent. We will reply using the contact details you provided.',
  unavailable: 'Online sending is currently unavailable. Please contact us by telephone, e-mail or a messaging app.',
  rateLimited: 'Too many attempts. Try again in a few minutes or contact us directly.',
  invalid: 'Check your contact and trip details, then try again.',
  failed: 'We could not confirm that your message was sent. Your details are still here, or you can contact us directly.',
}

async function isDeliveryAvailable() {
  try {
    const response = await fetch(endpoint, { cache: 'no-store', signal: AbortSignal.timeout(5_000) })
    return response.ok && (await response.json()).available === true
  } catch {
    return false
  }
}

export function bindInquiryForm(form, { beforeSend, additionalFields, afterSend } = {}) {
  if (!form) return
  const button = form.querySelector('button[type="submit"]')
  const status = form.querySelector('[data-inquiry-status]')
  let state = ''
  let draft = null
  const getFields = () => ({ ...Object.fromEntries(new FormData(form)), ...additionalFields?.(), kind: form.dataset.inquiryForm })

  const setState = (next) => {
    state = next
    const pending = state === 'pending'
    button.disabled = pending
    form.setAttribute('aria-busy', String(pending))
    status.hidden = !state
    status.dataset.state = state
    status.textContent = state ? tr(`contact.form.${state}`, messages[state]) : ''
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    if (state === 'pending' || beforeSend?.() === false) return

    const fields = getFields()
    const content = JSON.stringify(fields)
    setState('pending')
    if (!await isDeliveryAvailable()) {
      setState('unavailable')
      return
    }

    try {
      if (draft?.content !== content) draft = { content, submissionId: crypto.randomUUID() }
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...fields, submissionId: draft.submissionId }),
        signal: AbortSignal.timeout(25_000),
      })
      if (response.status === 503) return setState('unavailable')
      if (response.status === 429) return setState('rateLimited')
      if (response.status === 400) return setState('invalid')
      if (!response.ok || (await response.json()).sent !== true) return setState('failed')

      const receiptId = draft.submissionId
      draft = null
      if (JSON.stringify(getFields()) === content) {
        if (afterSend) afterSend()
        else form.reset()
      }
      setState('success')
      // Exclude the dedicated QA mailbox fixture. No form data enters analytics.
      if (String(fields.email || '').trim().toLowerCase() !== 'report-test@publicrentacar.invalid') {
        document.dispatchEvent(new CustomEvent('prc:lead', { detail: { kind: fields.kind, receiptId } }))
      }
    } catch {
      setState('failed')
    }
  })
  form.addEventListener('input', () => {
    if (state !== 'pending') setState('')
  })
  document.addEventListener('prc:langchange', () => setState(state))
  setState('')
}
