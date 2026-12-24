/**
 * Întrebările pe care le pune robotul („Întreabă-mă tu”, planul pentru test), făcute doar din cuvintele lecțiilor:
 * germană → română și invers. Formatul e cel al playerului comun (shared/exercitii.v1.js).
 */
import { norm, type AWord } from './assistant'

export interface QuizQuestion {
  type: 'mcq'
  /** textul întrebării; la germană → română e chiar cuvântul, ca în statisticile lecțiilor: greșelile de acolo revin aici */
  q: string
  qM: string
  options: string[]
  answer: number
  /** secțiunea din statistici, aceeași ca la lecții */
  sec: string
}
export interface QuizSet {
  id: string
  nume: string
  intrebari: () => QuizQuestion[]
  reguli: () => { titlu: string; text: string }[]
}

const WRONG = 3
const primary = (w: AWord) => w.translations[0] ?? ''

/**
 * Până la trei cuvinte care nu pot fi și ele răspunsul corect: nicio traducere comună și niciun termen comun, nici cu
 * răspunsul, nici între ele. Se pornește de lângă cuvânt (aceeași temă), mereu la fel pentru aceeași listă.
 */
export function wrongWords(target: AWord, pool: readonly AWord[], count = WRONG): AWord[] {
  const keys = (w: AWord) => [w.term, ...w.translations].map(norm)
  const used = new Set(keys(target))
  const at = pool.indexOf(target)
  const out: AWord[] = []
  for (let i = 1; i < pool.length && out.length < count; i++) {
    const w = pool[(at + i) % pool.length]!
    const ks = keys(w)
    if (!primary(w) || ks.some((k) => used.has(k))) continue
    ks.forEach((k) => used.add(k))
    out.push(w)
  }
  return out
}

/** Întrebările unui cuvânt, în ambele sensuri; niciuna dacă lecția nu are destule cuvinte diferite. */
export function wordQuestions(w: AWord, pool: readonly AWord[]): QuizQuestion[] {
  const ro = primary(w)
  const wrong = ro ? wrongWords(w, pool) : []
  if (wrong.length < 2) return []
  const sec = `${w.deckName} · Unitatea ${w.unitIndex + 1}`
  return [
    { type: 'mcq', q: w.term, qM: `Ce înseamnă „${w.term}”?`, options: [ro, ...wrong.map(primary)], answer: 0, sec },
    { type: 'mcq', q: `Cum se spune în germană „${ro}”?`, qM: `Cum se spune în germană „${ro}”?`, options: [w.term, ...wrong.map((x) => x.term)], answer: 0, sec },
  ]
}

/** Un set pentru fiecare lecție, în ordinea lecțiilor. Întrebările se fac abia când sunt cerute, o singură dată. */
export function quizSets(words: readonly AWord[]): QuizSet[] {
  const decks = new Map<string, AWord[]>()
  for (const w of words) decks.set(w.deckId, [...(decks.get(w.deckId) ?? []), w])
  return [...decks].map(([id, list]) => {
    let questions: QuizQuestion[] | undefined
    return {
      id,
      nume: list[0]!.deckName,
      intrebari: () => (questions ??= list.flatMap((w) => wordQuestions(w, list))),
      reguli: () => {
        const units = [...new Set(list.map((w) => w.unitIndex))].sort((a, b) => a - b)
        return units.map((u) => ({
          titlu: `Unitatea ${u + 1}`,
          text: list.filter((w) => w.unitIndex === u).map((w) => `${w.term} = ${w.translations.join(', ')}`).join('; '),
        }))
      },
    }
  }).sort((a, b) => a.nume.localeCompare(b.nume, 'ro', { numeric: true }))
}
