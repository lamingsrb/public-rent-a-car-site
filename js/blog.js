import '../css/base.css'
import '../css/blog.css'
import { initAnalytics } from './analytics.js'

const lang = document.documentElement.lang === 'sr-Latn' ? 'sr' : 'en'
try { localStorage.setItem('prc.lang', lang) } catch {}
initAnalytics()
