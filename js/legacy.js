import '../css/base.css'
import '../css/legacy.css'
import { initAnalytics } from './analytics.js'

initAnalytics()

const search = document.querySelector('[data-catalog-search]')
if (search) {
  const input = search.querySelector('[data-catalog-query]')
  const feedback = document.querySelector('[data-catalog-empty]')
  const normalize = value => value.normalize('NFD').replace(/\p{Mark}/gu, '').toLowerCase().trim()
  const cards = Array.from(document.querySelectorAll('[data-catalog-model]'), element => ({
    element, model: normalize(element.dataset.catalogModel),
  }))
  const apply = () => {
    const terms = normalize(input.value).split(/\s+/).filter(Boolean)
    let visible = 0
    for (const { element, model } of cards) {
      const matches = terms.every(term => model.includes(term))
      element.hidden = !matches
      if (matches) visible += 1
    }
    feedback.hidden = visible > 0
  }
  search.hidden = false
  input.addEventListener('input', apply)
  window.addEventListener('pageshow', apply)
  apply()
}
