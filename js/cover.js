import '../css/drive-cover.css'
import { MODE, REDUCED, scrollTo } from './motion.js'
import { t } from './i18n.js'
import { getVehicles, priceLabel, showCar } from './lib/vehicles.js'
const say = (key, en) => t(key) || en
export function init() {
  const root = document.getElementById('cover')
  if (!root) return
  const minCar=getVehicles().filter(v=>v.price_from_eur!=null).sort((a,b)=>a.price_from_eur-b.price_from_eur)[0]
  const paintPrice=()=>{
    root.querySelector('[data-hero-price]').textContent=priceLabel(minCar)
    root.querySelector('[data-karoq-price]').textContent=priceLabel(getVehicles().find(v=>v.id==='skoda-karoq'))
  }
  paintPrice();document.addEventListener('prc:langchange',paintPrice)
  const form = root.querySelector('[data-trip-form]')
  const from = form.elements.from, to = form.elements.to
  const error = form.querySelector('[data-trip-error]')
  const paintTripNote = () => {
    const note = document.querySelector('[data-fleet-trip]')
    if (note && !note.hidden) note.textContent = say('cover.datesSelected','Dates saved. Choose your car to prepare an enquiry.')
  }
  let pendingTrip = null
  document.addEventListener('prc:ready', () => {
    if (pendingTrip) document.dispatchEvent(new CustomEvent('prc:tripchange', { detail: pendingTrip }))
    pendingTrip = null
  }, { once: true })
  const today = () => {
    const parts = new Intl.DateTimeFormat('en-CA', {timeZone:'Europe/Belgrade',calendar:'gregory',numberingSystem:'latn',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date())
    return ['year','month','day'].map(type=>parts.find(part=>part.type===type).value).join('-')
  }
  function setDates() { from.min = today(); to.min = from.value || today() }
  setDates()
  from.addEventListener('input', () => { setDates(); error.textContent = ''; from.setCustomValidity(''); to.setCustomValidity('') })
  to.addEventListener('input', () => { error.textContent = ''; to.setCustomValidity('') })
  form.addEventListener('submit', e => {
    e.preventDefault(); setDates()
    if (from.value < today() || to.value <= from.value) {
      const msg = say('cover.dateError','Choose a pick-up date from today and a later return date.')
      error.textContent = msg; to.setCustomValidity(msg); to.reportValidity(); return
    }
    to.setCustomValidity(''); error.textContent = ''
    const trip = {pickup:form.elements.pickup.value,dropoff:'same',from:from.value,to:to.value,pickupTime:'10:00',dropoffTime:'10:00'}
    if (!window.__prcReady) pendingTrip = trip
    document.dispatchEvent(new CustomEvent('prc:tripchange', {detail:trip}))
    const note = document.querySelector('[data-fleet-trip]')
    if (note) { note.hidden = false; paintTripNote() }
    const heading=document.getElementById('fleet-title');heading.setAttribute('tabindex','-1');heading.focus({preventScroll:true});scrollTo('#fleet',{duration:.7}); history.replaceState(null,'','#fleet')
  })
  document.addEventListener('prc:tripupdate', e => { const d=e.detail||{}; if(d.from!=null)from.value=d.from;if(d.to!=null)to.value=d.to;if(d.pickup&&[...form.elements.pickup.options].some(o=>o.value===d.pickup))form.elements.pickup.value=d.pickup;setDates() })
  const story = root.querySelector('[data-drive-story]')
  const stage = root.querySelector('[data-drive-stage]')
  const host = root.querySelector('[data-drive-scene]')
  const poster = host.querySelector('[data-drive-poster]')
  const posterImage = poster.querySelector('img')
  const caption = root.querySelector('[data-scene-caption]')
  const acts = [...root.querySelectorAll('[data-drive-act]')]
  const topline = root.querySelector('.drive-topline')
  const modelNote = root.querySelector('.drive-model-note')
  const hud = root.querySelector('.drive-hud')
  let copyFrame = 0
  function fitStoryCopy() {
    copyFrame = 0
    if (root.classList.contains('has-photo-story') && matchMedia('(max-width:700px) and (max-height:760px) and (pointer:coarse)').matches) {
      stage.style.removeProperty('--drive-copy-top')
      stage.style.removeProperty('--drive-copy-bottom')
      stage.style.removeProperty('--drive-copy-edge')
      stage.style.removeProperty('--drive-copy-budget')
      stage.classList.remove('is-copy-tight')
      for (const act of acts) act.removeAttribute('data-lenis-prevent')
      return
    }
    const box = stage.getBoundingClientRect()
    const top = Math.ceil(topline.getBoundingClientRect().bottom - box.top + 10)
    const bottom = Math.floor(Math.min(modelNote.getBoundingClientRect().top, hud.getBoundingClientRect().top) - box.top - 18)
    stage.classList.remove('is-copy-tight')
    let height = Math.max(...acts.map(act => act.scrollHeight))
    if (height > bottom - top) {
      stage.classList.add('is-copy-tight')
      height = Math.max(...acts.map(act => act.scrollHeight))
    }
    const preferred = innerWidth <= 700 ? (box.height <= 760 ? 116 : 127) : Math.min(175, box.height * .20)
    const copyTop = Math.max(top, Math.min(preferred, bottom - height))
    stage.style.setProperty('--drive-copy-top', `${copyTop}px`)
    stage.style.setProperty('--drive-copy-bottom', `${Math.max(0, box.height - bottom)}px`)
    for (const act of acts) act.toggleAttribute('data-lenis-prevent', act.scrollHeight > act.clientHeight + 1)
    const current = acts.find(act => act.classList.contains('is-current')) || acts[0]
    if (innerWidth <= 700) {
      stage.style.setProperty('--drive-copy-edge', `${Math.ceil(current.getBoundingClientRect().bottom - box.top + 12)}px`)
    } else {
      // Protect actual glyphs/controls rather than the unused width of a heading.
      const walker = document.createTreeWalker(current, NodeFilter.SHOW_TEXT)
      const range = document.createRange()
      let right = box.left, node
      while ((node = walker.nextNode())) {
        if (!node.textContent.trim()) continue
        range.selectNodeContents(node)
        for (const rect of range.getClientRects()) right = Math.max(right, rect.right)
      }
      for (const control of current.querySelectorAll('a,button,input,select,.drive-facts,.drive-tariff')) right = Math.max(right, control.getBoundingClientRect().right)
      stage.style.setProperty('--drive-copy-edge', `${Math.ceil(right - box.left + 16)}px`)
    }
    stage.style.setProperty('--drive-copy-budget', `${Math.ceil(copyTop + height + 12)}px`)
    stage.dispatchEvent(new CustomEvent('prc:drive-copyfit', { bubbles: true }))
  }
  const scheduleCopyFit = () => { if (!copyFrame) copyFrame = requestAnimationFrame(fitStoryCopy) }
  const copyObserver = new ResizeObserver(scheduleCopyFit)
  ;[stage, topline, modelNote, hud, ...acts].forEach(element => copyObserver.observe(element))
  document.fonts.ready.then(scheduleCopyFit)
  acts.forEach(act => act.addEventListener('transitionend', event => { if (event.propertyName === 'transform') scheduleCopyFit() }))
  document.addEventListener('prc:langchange', scheduleCopyFit)
  addEventListener('pagehide', event => {
    if (event.persisted) return
    copyObserver.disconnect()
    if (copyFrame) cancelAnimationFrame(copyFrame)
    document.removeEventListener('prc:langchange', scheduleCopyFit)
  })
  const stops = [0, .34, .67, 1]
  const buttons = [...root.querySelectorAll('[data-story-stop]')]
  let scene, progress = 0, chapter = 0, queued = 0, hasRenderedModel = false
  let sceneState = 'loading', fallbackReason = ''
  const explicitPoster = new URLSearchParams(location.search).get('scene') === 'poster'
  let staticStory = REDUCED || MODE !== 'full' || explicitPoster
  const setSceneState = (next, reason = '') => {
    sceneState = next
    fallbackReason = next === 'fallback' && typeof reason === 'string' ? reason : ''
    stage.dataset.sceneState = host.dataset.sceneState = next
    if (fallbackReason) stage.dataset.fallbackReason = host.dataset.fallbackReason = fallbackReason
    else { delete stage.dataset.fallbackReason; delete host.dataset.fallbackReason }
    poster.hidden = next !== 'fallback'
    if (next === 'fallback') posterImage.loading = 'eager'
    host.classList.toggle('is-live', next === 'ready')
  }
  setSceneState('loading')
  const setChapter = next => {
    chapter = next
    stage.dataset.chapter = String(next)
    acts.forEach((act, i) => {
      const current = i === next
      act.classList.toggle('is-current', current)
      act.setAttribute('aria-hidden', String(!current))
      act.inert = !current
      if (current) act.scrollTop = 0
    })
    buttons.forEach((button, i) => {
      if (i === next) button.setAttribute('aria-current', 'step')
      else button.removeAttribute('aria-current')
    })
    scheduleCopyFit()
  }
  function update() {
    queued = 0
    const rect = story.getBoundingClientRect()
    const span = Math.max(1, story.offsetHeight - stage.offsetHeight)
    progress = staticStory ? 0 : Math.max(0, Math.min(1, -rect.top / span))
    const next = progress < .19 ? 0 : progress < .49 ? 1 : progress < .80 ? 2 : 3
    if (next !== chapter) setChapter(next)
    stage.style.setProperty('--story-progress', progress.toFixed(4))
    scene?.setProgress(progress)
  }
  const onScroll = () => { if (!queued) queued = requestAnimationFrame(update) }
  addEventListener('scroll', onScroll, { passive:true })
  addEventListener('resize', onScroll, { passive:true })
  addEventListener('pageshow', onScroll)
  buttons.forEach((button, i) => button.addEventListener('click', () => {
    const y = story.getBoundingClientRect().top + window.scrollY + stops[i] * Math.max(1, story.offsetHeight-stage.offsetHeight)
    scrollTo(y, {duration:.8})
  }))
  root.querySelector('[data-story-car]').addEventListener('click', event => {
    event.preventDefault()
    showCar(event.currentTarget.dataset.storyCar, {open:true,source:'story'})
  })
  setChapter(0); update()
  const liveCaption = () => {
    caption.textContent = say('cover.sceneNote','Škoda Karoq · detailed 3D model (2019 version)')
    caption.removeAttribute('data-i18n')
  }
  const fallback = (reason = 'scene-unavailable') => {
    setSceneState('fallback', reason)
    caption.setAttribute('data-i18n','cover.photoNote')
    caption.textContent=say('cover.photoNote','Our Škoda Karoq · actual fleet photograph')
    if (!hasRenderedModel) {staticStory = true;root.classList.add('has-photo-story')}
    scheduleCopyFit()
    update()
  }
  if (new URLSearchParams(location.search).get('qa') === '1') {
    window.__prcDrive = { snapshot: () => ({progress,chapter,staticStory,sceneState,fallbackReason,storyHeight:story.offsetHeight,stageHeight:stage.offsetHeight,...(scene?.stats() || {})}) }
  }
  document.addEventListener('prc:langchange', () => {setDates();paintTripNote();if(scene&&host.classList.contains('is-live'))liveCaption()})
  if (staticStory) {fallback(explicitPoster ? 'explicit-poster' : REDUCED ? 'motion-disabled' : `mode-${MODE}`);return}
  const load = async () => {
    try {
      const probe=document.createElement('canvas'), gl=probe.getContext('webgl2')
      if (!gl) return fallback('webgl-unavailable')
      gl.getExtension('WEBGL_lose_context')?.loseContext()
      const { mountDriveScene } = await import('./lib/drive-scene.js')
      scene = await mountDriveScene(host, {
        onReady: () => {hasRenderedModel=true;staticStory=false;root.classList.remove('has-photo-story');setSceneState('ready');liveCaption();update()},
        onFallback: fallback,
      })
      if (!scene) return fallback()
      update()
      addEventListener('pagehide', event => {
        if (event.persisted) return
        removeEventListener('scroll',onScroll)
        removeEventListener('resize',onScroll)
        removeEventListener('pageshow',onScroll)
        scene.dispose()
      })
    } catch (error) {if(sceneState!=='fallback')fallback('scene-load-failed');console.warn('[drive] Actual fleet photo fallback:',error.message)}
  }
  const defer = () => {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if ('requestIdleCallback' in window) requestIdleCallback(load,{timeout:1200})
      else setTimeout(load,0)
    }))
  }
  if ('IntersectionObserver' in window) {
    const io=new IntersectionObserver(entries => {if(entries.some(entry=>entry.isIntersecting)){io.disconnect();defer()}},{rootMargin:'120px'})
    io.observe(stage)
  } else defer()
}
