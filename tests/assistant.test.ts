import { describe, expect, it } from 'vitest'
import { answer, norm, suggestions, type AWord } from '../src/core/assistant'

const w = (o: Partial<AWord> & Pick<AWord, 'term' | 'translations'>): AWord => ({ id: o.term, deckId: 'd1', deckName: 'Lektion', unitIndex: 0, ...o })
const WORDS: AWord[] = [
  w({ term: 'das Haus', translations: ['casa'], gender: 'das', plural: 'Häuser' }),
  w({ term: 'die Mutter', translations: ['mama', 'mama (mamă)'], gender: 'die', plural: 'Mütter' }),
  w({ term: 'gehen', translations: ['a merge'], present: ['gehe', 'gehst', 'geht', 'gehen', 'geht', 'gehen'] }),
  w({ term: 'einundzwanzig', translations: ['douăzeci și unu'], value: 21 }),
  w({ term: 'zwanzig', translations: ['douăzeci'], value: 20 }),
]

describe('assistant', () => {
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
