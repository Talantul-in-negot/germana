import { liveQuery } from 'dexie'
import { PERSONS } from '../core/conjugation'
import { answer, didYouMean, examples, practiceRoute, suggestions, toAWord, type AWord, type Block } from '../core/assistant'
import { quizSets, type QuizSet } from '../core/robotQuiz'
import { db } from '../data/db'
import { setMeta } from '../data/repo'
import { t } from '../i18n'
import { isKeyboardOpen } from './keyboard'
import { statPornire } from './statistici'

/**
 * Asistentul „Întreabă-mă”: robotul comun (shared/robotel.v2.js, același ca în celelalte aplicații).
 * Motorul face robotul 3D, fereastra, sugestiile, salutul și reacțiile; aplicația îi dă doar răspunsurile,
 * din `core/assistant.ts` (cuvintele din lecții, conjugări, numere, întrebări despre aplicație).
 * Fără motor (prima pornire fără internet) aplicația merge la fel, doar fără asistent.
 */

interface Motor {
  h(tag: string, attrs?: Record<string, unknown>, ...kids: unknown[]): HTMLElement
  init(cfg: Record<string, unknown>): void
  titlu(text: string | null): void
  open(): void
  close(): void
  ask(q: string): void
  apropiate(cand: { label: string; n: string }[], query: string, max?: number): string[]
}

const motor = () => (globalThis as { Robotel?: Motor }).Robotel
const DECK_ROUTE = /^\/(?:lesson|test|drill|conj|decks)\/([^/]+)/
const path = () => window.location.hash.replace(/^#/, '') || '/' // HashRouter

let words: AWord[] = []
let activeDeck: string | undefined
let sets: QuizSet[] = [] // lecțiile, ca seturi de întrebări pentru „Întreabă-mă tu” și planul de test
let learned = new Set<string>() // cuvintele la care s-a lucrat deja
let tip = Math.floor(Math.random() * 5)
let corners = 0
let started = false

/** Deschide asistentul (animalul din colțul exercițiilor). */
export const robotOpen = () => motor()?.open()

/** Un ecran cu propriul animal în colț înregistrează aici; robotul plutitor se dă la o parte cât timp există. */
export function registerCorner(): () => void {
  corners++
  document.body.classList.add('rb-corner')
  return () => {
    corners--
    if (corners <= 0) document.body.classList.remove('rb-corner')
  }
}

function syncBody() {
  document.body.classList.toggle('rb-home', path() === '/')
  const vv = window.visualViewport
  document.body.classList.toggle('rb-kb', !!vv && isKeyboardOpen(vv.height, window.innerHeight))
}

// cuvintele și lecția activă, ținute la zi din baza de date (răspunsul motorului e sincron)
function watchData() {
  liveQuery(async () => {
    const [decks, rows] = await Promise.all([db.decks.toArray(), db.words.toArray()])
    const names = new Map(decks.map((d) => [d.id, d.name]))
    return rows.map((w) => toAWord(w, names.get(w.deckId) ?? ''))
  }).subscribe({ next: (r) => { words = r; sets = quizSets(r) }, error: () => undefined })
  liveQuery(async () => {
    const active = (await db.meta.get('activeProfileId'))?.value
    const rows = await db.progress.toArray()
    return new Set(rows.filter((p) => !active || p.profileId === active).map((p) => p.wordId))
  }).subscribe({ next: (r) => (learned = r), error: () => undefined })
  liveQuery(() => db.meta.get('activeDeckId')).subscribe({ next: (m) => (activeDeck = m?.value as string | undefined), error: () => undefined })
}

// motorul și three.js ajung în cache odată cu primul drum prin service worker: robotul merge apoi și fără internet.
// Pe telefon three.js (600 KB) nu se aduce din timp: motorul îl cere abia când se deschide robotul; fără el rămâne robotul desenat
function warmCache() {
  const src = document.querySelector<HTMLScriptElement>('script[src*="robotel.v2.js"]')?.src
  const sw = navigator.serviceWorker
  if (!src || !sw) return
  const files = window.matchMedia?.('(pointer: coarse)').matches ? [src] : [src, src.replace(/[^/]*$/, '') + 'vendor/three.r128.min.js']
  const fetchAll = () => void Promise.all(files.map((f) => fetch(f))).catch(() => undefined)
  // la prima vizită pagina nu e încă controlată de service worker: cererile trebuie să treacă prin el ca să intre în cache
  void sw.ready.then(() => (sw.controller ? fetchAll() : sw.addEventListener('controllerchange', fetchAll, { once: true })))
}

function nodes(R: Motor, blocks: Block[]): HTMLElement[] {
  const { h } = R
  const go = (to: string) => {
    R.close()
    window.location.hash = '#' + to
  }
  return blocks.map((b) => {
    if (b.kind === 'text') return h('div', { class: 'helper-card' }, h('p', {}, h('b', {}, b.text)))
    if (b.kind === 'none') {
      return h('div', { class: 'helper-card' }, h('p', {}, h('b', {}, t('assistant.none'))), h('p', {}, t('assistant.noneHelp')))
    }
    if (b.kind === 'maybe') {
      return h('div', { class: 'helper-card' }, h('p', {}, t('assistant.maybe')),
        ...b.suggestions.map((x) => h('button', { type: 'button', class: 'askq', onclick: () => R.ask(x) }, x)))
    }
    if (b.kind === 'faq') {
      const { faq } = b
      return h('div', { class: 'helper-card' }, h('p', {}, h('b', {}, faq.q)), h('p', {}, faq.a),
        faq.go ? h('button', { type: 'button', class: 'btn sec', onclick: () => go(faq.go!.to) }, faq.go.label) : null)
    }
    const w = b.word
    const isVerb = !!w.present && w.present.length === 6
    return h('div', { class: 'helper-card' },
      h('p', { class: 'helper-kind' }, w.deckName),
      h('p', {}, h('b', {}, w.term)),
      h('p', {}, w.translations.join(' | ')),
      w.plural ? h('p', {}, `Plural: ${w.plural}`) : null,
      isVerb ? h('ul', { class: 'rb-conj' }, ...PERSONS.map((p, i) => h('li', {}, `${p} `, h('b', {}, w.present![i])))) : null,
      h('button', { type: 'button', class: 'btn', onclick: () => void setMeta('activeDeckId', w.deckId).then(() => go('/')) }, t('assistant.goLesson')),
      isVerb ? h('button', { type: 'button', class: 'btn sec', onclick: () => go(`/conj/${w.deckId}/${w.id}`) }, t('assistant.practiseVerb')) : null)
  })
}

export function startRobotel(): void {
  const R = motor()
  if (!R || started) return
  started = true
  watchData()
  syncBody()
  window.addEventListener('hashchange', syncBody)
  window.visualViewport?.addEventListener('resize', syncBody)
  warmCache()

  statPornire()
  R.init({
    titlu: t('assistant.title'),
    subtitlu: t('assistant.subtitle'),
    placeholder: t('assistant.placeholder'),
    nota: t('assistant.note'),
    salut: t('assistant.greet'),
    aplicatiaIntai: true, // „bună ziua” și „mulțumesc” sunt și cuvinte din lecții: întâi traducerea, apoi răspunsul comun
    app: 'germana',
    teme: true, // după un cuvânt: „dă-mi un exemplu”, „dă-mi un exercițiu”
    pot: t('assistant.can'),
    progres: t('assistant.moveProgress'),
    pasi: () => [{ rang: 4, text: t('assistant.nextLesson'), buton: t('assistant.goLesson'), mergi: () => { window.location.hash = '#/' } }],
    planLectie: 'învață cuvintele',
    seturi: () => {
      const started = new Set(words.filter((w) => learned.has(w.id)).map((w) => w.deckId))
      return sets.map((s) => ({
        nume: s.nume, intrebari: s.intrebari, reguli: s.reguli, vazut: started.has(s.id) || s.id === activeDeck,
        lectie: () => void setMeta('activeDeckId', s.id).then(() => { window.location.hash = '#/' }),
      }))
    },
    sugestii: () => suggestions(words, DECK_ROUTE.exec(path())?.[1] ?? activeDeck),
    raspunde: (q: string) => {
      let blocks = answer(q, words, q.startsWith('💡') ? tip++ : 0)
      if (!blocks.length) return null
      let gasit = blocks.every((b) => b.kind !== 'none')
      if (!gasit) {
        // nimic găsit: poate e o greșeală de scriere; motorul propune cuvinte apropiate
        const maybe = didYouMean(q, words, R)
        if (maybe.length) blocks = [{ kind: 'maybe', suggestions: maybe }]
        gasit = false
      }
      const first = blocks[0]
      const word = gasit && first?.kind === 'word' ? first.word : null
      const tema = word && {
        nume: word.term, text: '', exemple: examples(word),
        exercitiu: { buton: t('assistant.practise'), mergi: () => { window.location.hash = '#' + practiceRoute(word) } },
      }
      return { noduri: nodes(R, blocks), gasit, tema }
    },
  })

  // „Salut [nume]!” în titlul ferestrei, după profilul activ (profilul implicit „Elev” nu e un nume)
  liveQuery(async () => {
    const [profiles, active] = await Promise.all([db.profiles.toArray(), db.meta.get('activeProfileId')])
    const sorted = profiles.sort((a, b) => a.createdAt - b.createdAt)
    return (sorted.find((p) => p.id === active?.value) ?? sorted[0])?.name
  }).subscribe({
    next: (name) => R.titlu(name && name !== 'Elev' ? `Salut ${name}!` : null),
    error: () => undefined,
  })
}
