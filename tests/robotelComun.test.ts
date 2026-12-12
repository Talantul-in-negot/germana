import { afterEach, describe, expect, it, vi } from 'vitest'
import { didYouMean, type AWord } from '../src/core/assistant'
import { loadEngine } from '../src/lib/robotelComun'

const w = (o: Partial<AWord> & Pick<AWord, 'term' | 'translations'>): AWord => ({ id: o.term, deckId: 'd1', deckName: 'Lektion', unitIndex: 0, ...o })
const WORDS: AWord[] = [
  w({ term: 'das Haus', translations: ['casa'], gender: 'das' }),
  w({ term: 'gehen', translations: ['a merge'] }),
  w({ term: 'das Haus', translations: ['casa'], gender: 'das' }), // același cuvânt în altă lecție
]

describe('didYouMean', () => {
  it('gives the engine each word once: term without article, translations without "a"', () => {
    const apropiate = vi.fn(() => ['Haus'])
    const out = didYouMean('Ce înseamnă hasu?', WORDS, { apropiate })
    expect(out).toEqual(['Haus'])
    const [cand, query, max] = apropiate.mock.calls[0] as unknown as [{ label: string; n: string }[], string, number]
    expect(cand.map((c) => c.n).sort()).toEqual(['casa', 'gehen', 'haus', 'merge'])
    expect(cand.find((c) => c.n === 'merge')?.label).toBe('a merge')
    expect(cand.find((c) => c.n === 'haus')?.label).toBe('Haus')
    expect(query).toBe('hasu') // fără „ce înseamnă”
    expect(max).toBe(3)
  })

  it('asks nothing when only filler words were written', () => {
    const apropiate = vi.fn(() => ['Haus'])
    expect(didYouMean('ce înseamnă?', WORDS, { apropiate })).toEqual([])
    expect(apropiate).not.toHaveBeenCalled()
  })
})

describe('loadEngine', () => {
  const g = globalThis as { Robotel?: unknown }
  afterEach(() => {
    delete g.Robotel
  })

  it('returns the engine when it is already on the page', async () => {
    g.Robotel = { apropiate: () => [] }
    expect(await loadEngine()).toBe(g.Robotel)
  })

  it('gives up quietly when there is no page to load a script into', async () => {
    expect(await loadEngine()).toBeUndefined()
  })
})
