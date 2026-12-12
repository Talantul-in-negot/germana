/**
 * The robot assistant: a 3D robot that follows you on every page; tap it and ask about words
 * or about the app. Answers come from the learner's own lessons (see core/assistant.ts).
 */
import { useLiveQuery } from 'dexie-react-hooks'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Animal } from '../art'
import { PERSONS } from '../core/conjugation'
import { answer, didYouMean, suggestions, toAWord, type AWord, type Block } from '../core/assistant'
import { db } from '../data/db'
import { useMeta } from '../data/hooks'
import { setMeta } from '../data/repo'
import { t } from '../i18n'
import { useKeyboardOpen } from '../lib/keyboard'
import { loadEngine } from '../lib/robotelComun'
import { Bot3D } from './Bot3D'

interface Api {
  open: () => void
  /** a screen with its own robot (the exercise header) registers here; the floating one steps aside */
  registerCorner: () => () => void
}
const Ctx = createContext<Api>({ open: () => {}, registerCorner: () => () => {} })
export const useAssistant = (): Api => useContext(Ctx)

function useAssistantWords(): AWord[] {
  const rows = useLiveQuery(async () => {
    const [decks, words] = await Promise.all([db.decks.toArray(), db.words.toArray()])
    const names = new Map(decks.map((d) => [d.id, d.name]))
    return words.map((w) => toAWord(w, names.get(w.deckId) ?? ''))
  }, [])
  return rows ?? []
}

const DECK_ROUTE = /^\/(?:lesson|test|drill|conj|decks)\/([^/]+)/

export function AssistantProvider({ children }: { children: ReactNode }) {
  const [isOpen, setOpen] = useState(false)
  const [corners, setCorners] = useState(0)
  const open = useCallback(() => setOpen(true), [])
  const registerCorner = useCallback(() => {
    setCorners((c) => c + 1)
    return () => setCorners((c) => c - 1)
  }, [])
  const api = useMemo(() => ({ open, registerCorner }), [open, registerCorner])
  return (
    <Ctx value={api}>
      {children}
      {corners === 0 && !isOpen && <FloatingBot onOpen={open} />}
      {isOpen && <AssistantPanel onClose={() => setOpen(false)} />}
    </Ctx>
  )
}

function FloatingBot({ onOpen }: { onOpen: () => void }) {
  const keyboard = useKeyboardOpen()
  const onHome = useLocation().pathname === '/'
  const [mood, setMood] = useState<'idle' | 'happy'>('idle')
  const wave = () => {
    setMood('happy')
    setTimeout(() => setMood('idle'), 1500)
    onOpen()
  }
  if (keyboard) return null
  return (
    <button
      type="button"
      aria-label={t('assistant.open')}
      title={t('assistant.open')}
      onClick={wave}
      data-testid="assistant-bot"
      className="fixed right-2 z-40 flex items-center justify-center bg-transparent"
      style={{ bottom: onHome ? 'calc(12.5rem + env(safe-area-inset-bottom))' : 'calc(5rem + env(safe-area-inset-bottom))', width: 64, height: 70 }}
    >
      <Bot3D mood={mood} w={64} h={70} fallback={<Animal kind="fawn" mood="idle" size={56} />} />
    </button>
  )
}

function AssistantPanel({ onClose }: { onClose: () => void }) {
  const nav = useNavigate()
  const loc = useLocation()
  const words = useAssistantWords()
  const activeDeck = useMeta<string>('activeDeckId')
  const deckId = DECK_ROUTE.exec(loc.pathname)?.[1] ?? activeDeck
  const [q, setQ] = useState('')
  const [asked, setAsked] = useState('')
  const [blocks, setBlocks] = useState<Block[]>([])
  const tip = useRef(Math.floor(Math.random() * 5))
  const input = useRef<HTMLInputElement>(null)
  const latest = useRef('')
  const chips = useMemo(() => suggestions(words, deckId), [words, deckId])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  useEffect(() => {
    input.current?.focus({ preventScroll: true })
  }, [])

  const ask = (text: string) => {
    const s = text.trim()
    if (!s) return
    setQ(s)
    setAsked(s)
    const out = answer(s, words, s.startsWith('💡') ? tip.current++ : 0)
    setBlocks(out)
    latest.current = s
    // nimic găsit: poate e o greșeală de scriere; motorul comun propune cuvinte apropiate
    if (out.length === 1 && out[0]!.kind === 'none') {
      void loadEngine().then((engine) => {
        if (!engine || latest.current !== s) return
        const suggestions = didYouMean(s, words, engine)
        if (suggestions.length) setBlocks([{ kind: 'maybe', suggestions }])
      })
    }
  }
  const goLesson = (w: AWord) => void setMeta('activeDeckId', w.deckId).then(() => { onClose(); nav('/') })
  const goVerb = (w: AWord) => { onClose(); nav(`/conj/${w.deckId}/${w.id}`) }
  const goTo = (to: string) => { onClose(); nav(to) }

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={t('assistant.title')} data-testid="assistant-panel">
      <button type="button" aria-label={t('common.close')} className="absolute inset-0 bg-black/30" onClick={onClose} />
      <div className="relative mx-auto mt-2 flex max-h-[82dvh] w-[calc(100%-1rem)] max-w-lg flex-col rounded-3xl bg-paper p-4 shadow-soft">
        <div className="mb-2 flex items-center gap-3">
          <span className="text-3xl" aria-hidden="true">🤖</span>
          <div className="min-w-0 flex-1">
            <strong className="block text-lg font-black">{t('assistant.title')}</strong>
            <span className="text-sm text-slate-600">{t('assistant.subtitle')}</span>
          </div>
          <button type="button" aria-label={t('common.close')} className="flex h-12 w-12 items-center justify-center rounded-full text-2xl font-black text-slate-600" onClick={onClose}>✕</button>
        </div>
        <div className="mb-2 flex flex-wrap gap-2">
          {chips.map((c) => (
            <button key={c} type="button" className="rounded-full border-2 border-slate-300 bg-white px-3 py-1.5 text-sm font-bold text-slate-700" onClick={() => ask(c)} data-testid="assistant-chip">{c}</button>
          ))}
        </div>
        <form className="mb-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); ask(q) }}>
          <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} maxLength={120} placeholder={t('assistant.placeholder')} aria-label={t('assistant.placeholder')}
            className="min-w-0 flex-1 rounded-2xl border-2 border-slate-300 bg-white px-3 py-2 text-base" data-testid="assistant-input" />
          <button type="submit" className="btn btn-primary !px-4">{t('assistant.ask')}</button>
        </form>
        <div className="min-h-0 flex-1 overflow-y-auto" aria-live="polite" data-testid="assistant-out">
          {asked && <p className="mb-2 text-sm font-bold text-slate-500">{asked}</p>}
          {blocks.map((b, i) => <BlockView key={i} block={b} goLesson={goLesson} goVerb={goVerb} goTo={goTo} ask={ask} />)}
        </div>
        <p className="mt-2 text-xs text-slate-500">{t('assistant.note')}</p>
      </div>
    </div>
  )
}

function BlockView({ block, goLesson, goVerb, goTo, ask }: { block: Block; goLesson: (w: AWord) => void; goVerb: (w: AWord) => void; goTo: (to: string) => void; ask: (text: string) => void }) {
  if (block.kind === 'maybe') {
    return (
      <div className="card mb-2" data-testid="assistant-maybe">
        <p className="mb-2 font-black">{t('assistant.maybe')}</p>
        <div className="flex flex-wrap gap-2">
          {block.suggestions.map((x) => (
            <button key={x} type="button" className="rounded-full border-2 border-slate-300 bg-white px-3 py-1.5 text-sm font-bold text-slate-700" onClick={() => ask(x)}>{x}</button>
          ))}
        </div>
      </div>
    )
  }
  if (block.kind === 'text') return <div className="card mb-2"><p className="font-bold">{block.text}</p></div>
  if (block.kind === 'none') {
    return (
      <div className="card mb-2" data-testid="assistant-none">
        <p className="font-black">{t('assistant.none')}</p>
        <p className="text-sm text-slate-600">{t('assistant.noneHelp')}</p>
      </div>
    )
  }
  if (block.kind === 'faq') {
    const { faq } = block
    return (
      <div className="card mb-2" data-testid="assistant-faq">
        <p className="font-black">{faq.q}</p>
        <p className="mb-2 text-sm text-slate-700">{faq.a}</p>
        {faq.go && <button type="button" className="btn btn-ghost !px-3 !py-1.5 !text-sm" onClick={() => goTo(faq.go!.to)}>{faq.go.label}</button>}
      </div>
    )
  }
  const w = block.word
  const isVerb = !!w.present && w.present.length === 6
  return (
    <div className="card mb-2" data-testid="assistant-word">
      <p className="text-xl font-black">{w.term}</p>
      <p className="font-bold text-slate-700">{w.translations.join(' | ')}</p>
      {w.plural && <p className="text-sm text-slate-600">Plural: {w.plural}</p>}
      {isVerb && (
        <ul className="my-2 grid grid-cols-2 gap-x-4 text-sm" data-testid="assistant-conj">
          {PERSONS.map((p, i) => <li key={p}><span className="text-slate-500">{p}</span> <b>{w.present![i]}</b></li>)}
        </ul>
      )}
      <p className="mb-2 text-xs text-slate-500">{w.deckName}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary !px-3 !py-1.5 !text-sm" onClick={() => goLesson(w)}>{t('assistant.goLesson')}</button>
        {isVerb && <button type="button" className="btn btn-ghost !px-3 !py-1.5 !text-sm" onClick={() => goVerb(w)}>{t('assistant.practiseVerb')}</button>}
      </div>
    </div>
  )
}
