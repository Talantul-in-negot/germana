// Jurnalul de răspunsuri al aplicației, în statisticile comune (shared/statistici.v1.js).
// Dacă scriptul comun nu e încărcat, nu se întâmplă nimic.
export interface Eveniment { e?: string; s?: string; ok: boolean; q?: string; c?: string; a?: string }
interface Statistici {
  log(app: string, ev: Eveniment): void
  start(cfg: { app: string; eticheta?: string }): void
}
const APP = 'germana'
const ETICHETA = 'Germană'
const comun = (): Statistici | undefined => (window as unknown as { Statistici?: Statistici }).Statistici

/** Răspunsurile la întrebările robotului (playerul comun) se scriu singure; lecțiile și testele trec prin `statRaspunsuri`. */
export function statPornire(): void {
  try { comun()?.start({ app: APP, eticheta: ETICHETA }) } catch { /* statisticile sunt opționale */ }
}

/** Se cheamă după ce datele sunt salvate, nu în tranzacție: un răspuns anulat nu intră în statistici. */
export function statRaspunsuri(lista: readonly Eveniment[]): void {
  try { const s = comun(); if (s) for (const ev of lista) s.log(APP, { e: ETICHETA, ...ev }) } catch { /* statisticile sunt opționale */ }
  // lecție sau test încheiat cu cel puțin 80% corecte (din minimum 5 răspunsuri): realizare
  if (lista.length >= 5 && lista.filter((x) => x.ok).length / lista.length >= 0.8) bucurie()
}

/** Realizare: robotul sare și se învârte (evenimentul e ascultat de robotul comun). */
export function bucurie() {
  try { document.dispatchEvent(new CustomEvent('robotel:bucurie')) } catch { /* robotul e opțional */ }
}

