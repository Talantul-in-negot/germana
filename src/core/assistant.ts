/**
 * The robot's brain: answers questions from the learner's own words and from a few pre-written
 * app answers. No AI — plain matching, like the Romanian app's assistant.
 */
import type { Word } from './types'

export interface AWord {
  id: string
  deckId: string
  deckName: string
  term: string
  translations: string[]
  gender?: string | undefined
  plural?: string | null | undefined
  present?: readonly string[] | undefined
  value?: number | undefined
  /** index of the matching unit inside its deck */
  unitIndex: number
  /** propozițiile cuvântului (separate cu „ // ”) și traducerile lor, în aceeași ordine */
  example?: string | undefined
  exampleRo?: readonly string[] | undefined
}

export interface Faq {
  id: string
  q: string
  a: string
  go?: { to: string; label: string }
}

export type Block =
  | { kind: 'faq'; faq: Faq }
  | { kind: 'word'; word: AWord; via?: string }
  | { kind: 'text'; text: string }
  | { kind: 'none' }
  /** nu s-a găsit nimic, dar sunt cuvinte apropiate („Voiai să spui…?”) */
  | { kind: 'maybe'; suggestions: string[] }

export function toAWord(w: Word, deckName: string): AWord {
  return {
    id: w.id, deckId: w.deckId, deckName, term: w.term, translations: w.translations, gender: w.gender, plural: w.plural,
    present: w.verb?.present, value: w.value, unitIndex: w.unitIndex,
    example: w.example, exampleRo: w.exampleRo,
  }
}

/** „Dă-mi un exemplu” despre un cuvânt: propozițiile lui; fără ele, cuvântul în formele pe care le știm. */
export function examples(w: AWord): string[] {
  const own = (w.example ?? '').split(' // ').map((s) => s.trim()).filter(Boolean)
  if (own.length > 0) return own.map((s, i) => (w.exampleRo?.[i] ? `${s} (${w.exampleRo[i]})` : s))
  const [ich, du, er, wir] = w.present ?? []
  if (ich && du && er && wir) return [`ich ${ich}, du ${du}`, `er / sie / es ${er}, wir ${wir}`]
  // fără propoziții inventate: unele cuvinte (das Wasser) nu merg cu „ein”
  return w.plural ? [`${w.term} → die ${w.plural.replace(ART, '')}`] : []
}

/** Unde se exersează un cuvânt: verbul la conjugare, restul în lecția lui. */
export const practiceRoute = (w: AWord): string =>
  w.present && w.present.length === 6 ? `/conj/${w.deckId}/${w.id}` : `/lesson/${w.deckId}?mode=unit&unit=${w.unitIndex}`

/** lower-case, no diacritics, ß→ss, only [a-z0-9 ] */
export function norm(s: string): string {
  return s.toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()
}

const STOP = new Set(
  ('ce cum cand cat cate unde care cine este e sunt se spune zice spuneti inseamna insemna in de la pe cu si sau un o al ale ai are am fi nu ma mi imi poti poate pot ' +
    'germana germane romana romaneste cuvantul cuvant cuvintele forma forme verbul verb articol articolul plural singular traducere tradu arata explica despre mai vreau vrei stiu pentru ca')
    .split(' '),
)

const ART = /^(der|die|das)\s+/
/** Question frames: what is left is the word asked about, even when it is a "stop word" (wo = unde, sein = a fi). */
const FRAME = /^(ce inseamna|ce este|ce e|cum se spune|cum se zice|cum spun|cum zic|cum se conjuga|conjuga|ce articol are|care e pluralul de la|care este pluralul de la|pluralul de la|pluralul lui)\s+/
const LANG_TAIL = /\s+(in|pe) (germana|romana|romaneste|nemteste)$/
const subjectOf = (n: string) => n.replace(FRAME, '').replace(LANG_TAIL, '')
const stripTr = (s: string) => s.replace(/^(a se|a|un|o)\s+/, '')

interface Keys {
  term: string[]
  tr: string[]
  forms: string[]
}
function keysOf(w: AWord): Keys {
  const term = [norm(w.term.replace(ART, '')), norm(w.term)].filter(Boolean)
  const tr = w.translations.flatMap((x) => [norm(x), norm(stripTr(norm(x)))]).filter(Boolean)
  const forms = [...(w.present ?? []).map(norm), ...(w.plural ? [norm(w.plural)] : [])].filter(Boolean)
  return { term: [...new Set(term)], tr: [...new Set(tr)], forms: [...new Set(forms)] }
}

function scoreWord(keys: Keys, toks: string[], phrase: string, subject: string): number {
  let sc = 0
  for (const k of toks) {
    if (keys.term.includes(k)) sc += 6
    else if (keys.tr.includes(k)) sc += 6
    else if (keys.forms.includes(k)) sc += 4
    else if (k.length >= 4 && keys.term.some((x) => x.startsWith(k))) sc += 3
    else if (keys.tr.some((x) => x.split(' ').includes(k))) sc += 3
    else if (k.length >= 4 && keys.tr.some((x) => x.startsWith(k))) sc += 2
  }
  if ([subject, phrase].some((x) => x && (keys.tr.includes(x) || keys.term.includes(x)))) sc += 10
  return sc
}

export const FAQS: Faq[] = [
  { id: 'learn', q: 'Cum învăț cu aplicația?', a: 'Alege o lecție pe cale și apasă pe o unitate. Lecția te întreabă cuvintele în mai multe feluri: alegi, scrii, potrivești perechi. Exersează puțin în fiecare zi: un cuvânt urcă în nivel când răspunzi corect în lecții diferite.', go: { to: '/', label: 'Mergi pe cale' } },
  { id: 'crowns', q: 'Cum iau bronz, argint și aur?', a: 'Coroana e pe unitate și depinde de nivelul mediu al cuvintelor ei: bronz la 30%, argint la 60%, aur la 85% din nivelul maxim. Un cuvânt urcă în nivel când răspunzi corect în lecții diferite. Ultimul nivel cere 2 zile diferite, deci aurul nu se ia într-o singură zi.', go: { to: '/', label: 'Vezi coroanele pe cale' } },
  { id: 'progress', q: 'Cum văd ce am învățat?', a: 'Pe pagina „Progres” vezi XP-ul, zilele la rând și cuvintele slabe sau stăpânite.', go: { to: '/progress', label: 'Deschide Progres' } },
  { id: 'weak', q: 'Cum recapitulez cuvintele greșite?', a: 'Pe cale apasă „Exersează cuvintele slabe”: primești cuvintele la care ai greșit sau pe care nu le-ai mai văzut de mult. „Test lecție” verifică toată lecția odată.', go: { to: '/', label: 'Mergi pe cale' } },
  { id: 'speed', q: 'Ce e „Viteza numerelor”?', a: 'Un joc rapid la lecția cu numere: apar numere și răspunzi cât poți de repede. Se găsește pe cale, sub numele lecției Zahlen.', go: { to: '/', label: 'Mergi pe cale' } },
  { id: 'decks', q: 'Cum adaug cuvinte sau lecții?', a: 'La „Pachete” poți importa o listă de cuvinte, poți adăuga cuvinte într-o lecție existentă și poți alege pe ce lecție lucrezi pe cale cu „Folosește pe cale”.', go: { to: '/decks', label: 'Deschide Pachete' } },
  { id: 'save', q: 'Unde se salvează progresul?', a: 'Pe acest dispozitiv, în browser. Aplicația merge și fără internet. Din „Setări” poți face o copie de siguranță și o poți încărca pe alt telefon.', go: { to: '/settings', label: 'Deschide Setări' } },
  { id: 'settings', q: 'Cum schimb sunetul sau obiectivul zilnic?', a: 'Din „Setări” poți porni sau opri sunetul, vocea și inimioarele și poți alege obiectivul zilnic de XP.', go: { to: '/settings', label: 'Deschide Setări' } },
  { id: 'robot', q: 'Ce poți face, robotule?', a: 'Te ajut cu cuvintele tale: scrie „Ce înseamnă Mutter?”, „Cum se spune a învăța?” sau „Cum se conjugă gehen?” și îți arăt răspunsul și lecția lui. Răspund doar din lecțiile din aplicație, nu sunt inteligență artificială.' },
]

const FAQ_MATCH: [string, RegExp][] = [
  ['crowns', /bronz|argint|\baur\b|coroan|stapan|nivelul|3 stele/],
  ['weak', /greseal|cuvinte slabe|recapitul|repet|\btest\b/],
  ['speed', /viteza|joc rapid|drill/],
  ['decks', /import|pachet|adaug|lectie noua|lista de cuvinte|folosesc pe cale/],
  ['save', /salv|backup|copie de sig|se pierde|offline|fara internet/],
  ['progress', /progres|(cat|ce) am invatat|statistic|streak|zile la rand|\bxp\b/],
  ['settings', /\bsunet|setari|inimi|vieti|obiectiv|voce/],
  ['robot', /robot|cine esti|ce poti|ce stii|ajutor/],
  ['learn', /cum (invat|incep|folosesc)|cum merge|cum se joaca/],
]

export const TIPS = [
  'Exersează 5 minute în fiecare zi: e mai bun decât o oră o dată pe săptămână.',
  'Spune cuvântul cu voce tare când îl scrii. Apasă și pe difuzor ca să-l auzi.',
  'La substantive învață mereu articolul împreună cu cuvântul: der, die sau das.',
  'La verbe, terminațiile se repetă: -e, -st, -t, -en, -t, -en. Învață-le ca pe un cântec.',
  'Dacă greșești, nu e nimic: cuvintele grele revin mai des până le știi.',
]

export interface AssistantContext {
  /** the lesson the learner is looking at / working on, if any */
  deckId?: string | undefined
}

export function answer(question: string, words: readonly AWord[], tipIndex = 0): Block[] {
  const n = norm(question)
  if (!n) return []
  if (question.trim().startsWith('💡')) return [{ kind: 'text', text: TIPS[tipIndex % TIPS.length] as string }]

  const out: Block[] = []
  const toks = n.split(' ').filter((w) => w.length > 1 && !STOP.has(w))
  const phrase = toks.join(' ')
  const subject = subjectOf(n)

  // exact number question: "cât e 21", "21"
  const num = /\b(\d{1,2})\b/.exec(n)
  const wantsConj = /conjug|persoan|prezent|forme/.test(n)

  const hits = words
    .map((w) => ({ w, sc: (num && w.value === Number(num[1]) ? 12 : 0) + scoreWord(keysOf(w), toks, phrase, subject) }))
    .filter((x) => x.sc >= 3)
    .sort((a, b) => b.sc - a.sc)
  const top = hits[0]?.sc ?? 0

  const faqId = FAQ_MATCH.find(([, re]) => re.test(n))?.[0]
  const faq = faqId ? FAQS.find((f) => f.id === faqId) : undefined
  if (faq && top < 9) out.push({ kind: 'faq', faq })

  if (hits.length > 0 && !(faq && top < 9)) {
    // keep the strong matches only (dedupe same term in different decks)
    const seen = new Set<string>()
    for (const h of hits) {
      if (h.sc < top * 0.6 || out.length >= 3) continue
      const key = norm(h.w.term)
      if (seen.has(key)) continue
      seen.add(key)
      out.push({ kind: 'word', word: h.w, ...(wantsConj ? { via: 'conj' } : {}) })
    }
  }
  if (out.length === 0) out.push({ kind: 'none' })
  return out
}

/** Cele mai apropiate cuvinte din lecții de ce a scris elevul (greșeli de scriere), cu ajutorul motorului comun. */
export function didYouMean(question: string, words: readonly AWord[], engine: { apropiate(cand: { label: string; n: string }[], query: string, max?: number): string[] }, max = 3): string[] {
  const query = norm(question).split(' ').filter((w) => w.length > 1 && !STOP.has(w)).join(' ')
  if (!query) return []
  const cand = new Map<string, { label: string; n: string }>()
  for (const w of words) {
    // termenul fără articol și traducerile fără „a”/„un”/„o” (ca în căutarea normală)
    const forms: [string, string][] = [[w.term.replace(ART, ''), norm(w.term.replace(ART, ''))], ...w.translations.map((x): [string, string] => [x, norm(stripTr(norm(x)))])]
    for (const [label, n] of forms) if (n && !cand.has(n)) cand.set(n, { label, n })
  }
  return engine.apropiate([...cand.values()], query, max)
}

/** Suggestion chips: app basics plus a word question from the current lesson. */
export function suggestions(words: readonly AWord[], deckId: string | undefined): string[] {
  const inDeck = deckId ? words.filter((w) => w.deckId === deckId) : []
  const pool = inDeck.length ? inDeck : words
  const list: string[] = []
  const noun = pool.find((w) => w.gender)
  const verb = pool.find((w) => w.present && w.present.length === 6)
  const any = pool.find((w) => !w.gender && !w.present) ?? pool[0]
  if (any) list.push(`Ce înseamnă ${any.term.replace(ART, '')}?`)
  else if (noun) list.push(`Ce înseamnă ${noun.term.replace(ART, '')}?`)
  if (verb) list.push(`Cum se conjugă ${verb.term}?`)
  list.push('Cum iau bronz, argint și aur?', 'Cum învăț cu aplicația?', '💡 Un sfat')
  return [...new Set(list)].slice(0, 5)
}
