/**
 * Exercise shortcuts (Enter, 1-4, d/r/a) listen on the whole window. A key typed into the robot,
 * into a dialog, on the robot button, or as part of a browser shortcut is not an answer.
 */
export function isExerciseKey(e: KeyboardEvent, doc: Document = document): boolean {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return false
  if (doc.body.classList.contains('helper-open') || doc.querySelector('[aria-modal="true"]')) return false
  const el = e.target as Element | null
  return !el?.closest?.('[role="dialog"], .ex-corner, .mascot')
}
