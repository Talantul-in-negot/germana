/**
 * Motorul comun al robotelului (shared/robotel.v2.js, același site, folosit și de celelalte aplicații).
 * Aici folosim din el doar „Voiai să spui…?”: când nu se găsește nimic, propune cele mai apropiate cuvinte
 * (greșeli de scriere). Se încarcă abia atunci, nu la pornirea aplicației; offline merge dacă a fost deja
 * folosit o dată (vezi runtimeCaching în vite.config.ts). Fără el, robotul răspunde ca până acum.
 */

export interface Engine {
  /** cele mai apropiate expresii de întrebare: cand = [{ label, n }], n = textul normalizat */
  apropiate(cand: { label: string; n: string }[], query: string, max?: number): string[]
}

export const ENGINE_URL = 'https://talantul-in-negot.github.io/shared/robotel.v2.js?v=5'

let pending: Promise<Engine | undefined> | undefined

export function loadEngine(timeoutMs = 4000): Promise<Engine | undefined> {
  const have = (): Engine | undefined => (globalThis as { Robotel?: Engine }).Robotel
  if (have()) return Promise.resolve(have())
  if (typeof document === 'undefined') return Promise.resolve(undefined)
  pending ??= new Promise<Engine | undefined>((resolve) => {
    const s = document.createElement('script')
    const done = (e: Engine | undefined) => {
      clearTimeout(timer)
      if (!e) pending = undefined // data viitoare, când e rețea, se încearcă din nou
      resolve(e)
    }
    const timer = setTimeout(() => done(undefined), timeoutMs)
    s.src = ENGINE_URL
    s.async = true
    s.onload = () => done(have())
    s.onerror = () => done(undefined)
    document.head.append(s)
  })
  return pending
}
