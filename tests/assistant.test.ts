import { describe, expect, it } from 'vitest'
import { FAQS, answer, examples, norm, practiceRoute, suggestions, type AWord } from '../src/core/assistant'
import { parseWordList, rowToInput } from '../src/core/parser'
import { GERMAN_SEEDS } from '../src/data/seed'

const w = (o: Partial<AWord> & Pick<AWord, 'term' | 'translations'>): AWord => ({ id: o.term, deckId: 'd1', deckName: 'Lektion', unitIndex: 0, ...o })
const WORDS: AWord[] = [
  w({ term: 'das Haus', translations: ['casa'], gender: 'das', plural: 'Häuser' }),
  w({ term: 'die Mutter', translations: ['mama', 'mama (mamă)'], gender: 'die', plural: 'Mütter' }),
  w({ term: 'gehen', translations: ['a merge'], present: ['gehe', 'gehst', 'geht', 'gehen', 'geht', 'gehen'] }),
  w({ term: 'einundzwanzig', translations: ['douăzeci și unu'], value: 21 }),
  w({ term: 'zwanzig', translations: ['douăzeci'], value: 20 }),
]

describe('assistant', () => {
  it('finds every seed word, also when its translation is a "stop word"', async () => {
    const seed = GERMAN_SEEDS.flatMap((s) =>
      parseWordList(s.text).rows.filter((r) => r.valid).map(rowToInput).map((x, i) => ({ ...x, id: `${s.key}-${i}`, deckId: s.key, deckName: s.name, unitIndex: 0, present: x.verb?.present, value: x.value })),
    ) as unknown as AWord[]
    const missed: string[] = []
    const check = (q: string, id: string) => {
      if (!answer(q, seed).some((b) => b.kind === 'word' && b.word.id === id)) missed.push(q)
    }
    for (const word of seed) {
      check(`Ce înseamnă ${word.term}?`, word.id)
      for (const tr of word.translations) check(`Cum se spune ${tr}?`, word.id)
    }
    expect(missed).toEqual([])
  })
  it('each app question opens its own answer', () => {
    for (const f of FAQS) expect(answer(f.q, WORDS)[0], f.q).toMatchObject({ kind: 'faq', faq: { id: f.id } })
  })
  it('norm strips diacritics and ß', () => {
    expect(norm('Größe, Mütter! știu')).toBe('grosse mutter stiu')
  })
  it('finds a German word by term, with or without article', () => {
    for (const q of ['Ce înseamnă Haus?', 'das haus', 'haus']) {
      const [b] = answer(q, WORDS)
      expect(b).toMatchObject({ kind: 'word', word: { term: 'das Haus' } })
    }
  })
  it('finds a word by its Romanian translation (verbs without "a")', () => {
    expect(answer('Cum se spune a merge?', WORDS)[0]).toMatchObject({ kind: 'word', word: { term: 'gehen' } })
    expect(answer('cum se spune casa', WORDS)[0]).toMatchObject({ kind: 'word', word: { term: 'das Haus' } })
  })
  it('finds a verb by one of its forms', () => {
    expect(answer('gehst', WORDS)[0]).toMatchObject({ kind: 'word', word: { term: 'gehen' } })
  })
  it('answers number questions', () => {
    expect(answer('cât e 21', WORDS)[0]).toMatchObject({ kind: 'word', word: { term: 'einundzwanzig' } })
  })
  it('answers app questions with a pre-written card and a link', () => {
    const [b] = answer('Cum iau bronz și aur?', WORDS)
    expect(b).toMatchObject({ kind: 'faq', faq: { id: 'crowns' } })
    expect(answer('cum învăț cu aplicația', WORDS)[0]).toMatchObject({ kind: 'faq', faq: { id: 'learn' } })
  })
  it('says so when nothing matches, and tips on the lightbulb chip', () => {
    expect(answer('xyzqq', WORDS)).toEqual([{ kind: 'none' }])
    expect(answer('💡 Un sfat', WORDS)[0]).toMatchObject({ kind: 'text' })
  })
  it('suggests chips from the current lesson', () => {
    const chips = suggestions(WORDS, 'd1')
    expect(chips.some((c) => c.startsWith('Ce înseamnă'))).toBe(true)
    expect(chips.some((c) => c.includes('conjugă gehen'))).toBe(true)
    expect(chips.length).toBeLessThanOrEqual(5)
  })
})

describe('follow-up about a word', () => {
  it('gives its own sentences with their translations, otherwise the forms we know', () => {
    expect(examples(w({ term: 'das Haus', translations: ['casa'], example: 'Das Haus ist groß. // Ich gehe nach Hause.', exampleRo: ['Casa e mare.'] }))).toEqual(['Das Haus ist groß. (Casa e mare.)', 'Ich gehe nach Hause.'])
    expect(examples(WORDS[2] as AWord)).toEqual(['ich gehe, du gehst', 'er / sie / es geht, wir gehen'])
    expect(examples(WORDS[0] as AWord)).toEqual(['das Haus → die Häuser'])
    expect(examples(w({ term: 'heute', translations: ['azi'] }))).toEqual([])
  })
  it('practises a verb in the conjugation screen and any other word in its lesson', () => {
    expect(practiceRoute(WORDS[2] as AWord)).toBe('/conj/d1/gehen')
    expect(practiceRoute(w({ term: 'heute', translations: ['azi'], unitIndex: 2 }))).toBe('/lesson/d1?mode=unit&unit=2')
  })
})
