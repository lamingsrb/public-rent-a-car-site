import { readFileSync } from 'node:fs'

const business = JSON.parse(readFileSync(new URL('./data/business.json', import.meta.url), 'utf8'))
const company = business.legal_entity
const emailLink = business.contacts_and_socials.find(({ url }) => url.startsWith('mailto:')).url
const creatorUrl = 'https://bizflowai.io/?utm_source=publicrentacar&utm_medium=footer&utm_campaign=creator_credit'
const copy = {
  en: [`${company.branch} branch`, 'Website by'],
  sr: [`Ogranak ${company.branch}`, 'Sajt izradio'],
  de: [`Niederlassung ${company.branch}`, 'Website von'],
  it: [`Filiale ${company.branch}`, 'Sito realizzato da'],
  ru: [`Филиал ${company.branch}`, 'Сайт разработан'],
  tr: [`${company.branch} şubesi`, 'Web sitesi yapımı'],
}
const escape = value => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])

export function renderFooterDetails(lang) {
  const [branch, credit] = copy[lang] || copy.en
  return `<div class="site-footer-details">
    <address class="site-footer-details__company">
      <strong>${escape(company.name)}</strong>
      <span data-i18n="footer.branch">${escape(branch)}</span>
      <span>${escape(company.address)}</span>
      <span>PIB ${escape(company.tax_id)} · MB ${escape(company.registration_number)}</span>
      <a href="${escape(emailLink)}">${escape(emailLink.slice(7))}</a>
    </address>
    <p class="site-footer-details__credit"><span data-i18n="footer.credit">${escape(credit)}</span> <a href="${escape(creatorUrl)}" rel="sponsored nofollow">BizFlowAI</a></p>
  </div>`
}
