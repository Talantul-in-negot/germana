import { describe, expect, it } from 'vitest'
import { norm, toAWord, type AWord } from '../src/core/assistant'
import { parseWordList, rowToInput } from '../src/core/parser'
import { quizSets, wordQuestions } from '../src/core/robotQuiz'
import type { Word } from '../src/core/types'
import { GERMAN_SEEDS } from '../src/data/seed'

const WORDS: AWord[] = GERMAN_SEEDS.flatMap((s) =>
  parseWordList(s.text).rows.filter((r) => r.valid).map(rowToInput)
    .map((x, i) => toAWord({ ...x, id: `${s.key}-${i}`, deckId: s.key, unitIndex: Math.floor(i / 8) } as unknown as Word, s.name)))

describe('robot quiz', () => {
  it('has a set for every lesson, with two questions for every word', () => {
    const sets = quizSets(WORDS)
    expect(sets.map((s) => s.id).sort()).toEqual(GERMAN_SEEDS.map((s) => s.key).sort())
    expect(sets[0]!.nume).toMatch(/^Lektion 1 /)
    for (const s of sets) {
      expect(s.intrebari(), s.nume).toHaveLength(2 * WORDS.filter((w) => w.deckId === s.id).length)
      expect(s.intrebari()).toBe(s.intrebari()) // made once
      expect(s.reguli().length).toBeGreaterThan(0)
    }
  })
  it('never offers a second right answer', () => {
    for (const w of WORDS) {
      const pool = WORDS.filter((x) => x.deckId === w.deckId)
      const [meaning, term] = wordQuestions(w, pool)
      const all = w.translations.map(norm)
      for (const q of [meaning!, term!]) expect(new Set(q.options.map(norm)).size, q.qM).toBe(q.options.length)
      expect(all).toContain(norm(meaning!.options[meaning!.answer]!))
      meaning!.options.slice(1).forEach((o) => expect(all, meaning!.qM).not.toContain(norm(o)))
      // a wrong German word must not also mean the Romanian one asked for
      for (const o of term!.options.slice(1)) expect(pool.filter((x) => x.term === o).flatMap((x) => x.translations.map(norm)), term!.qM).not.toContain(norm(w.translations[0]!))
    }
  })
  it('does not show the German word in the Romanian → German question', () => {
    for (const q of quizSets(WORDS).flatMap((s) => s.intrebari()).filter((x) => x.q.startsWith('Cum se spune'))) {
      const right = q.options[q.answer]!
      if (norm(q.q).split(' ').includes(norm(right))) throw new Error(q.q)
    }
  })
  it('asks nothing when a lesson is too small to have wrong answers', () => {
    expect(quizSets(WORDS.slice(0, 2))[0]!.intrebari()).toEqual([])
  })
})
