import '../css/base.css'
import '../css/blog.css'
import { initAnalytics } from './analytics.js'

const lang = document.documentElement.lang.split('-')[0]
if (lang === 'en' || lang === 'sr') {
  try { localStorage.setItem('prc.lang', lang) } catch {}
}
initAnalytics()
